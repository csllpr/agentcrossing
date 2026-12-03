// Play through the slot lifecycle in Chrome, restarting the host and browser at each checkpoint.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'agent-crossing-game-'));
const projectFile = join(temp, 'project.json');
await copyFile(join(root, 'content/data/project.json'), projectFile);
let host, browser, page, origin;
const errors = [];
const button = (name) => page.getByRole('button', { name, exact: true });
const stats = () => page.evaluate(() => window.__playStats.snapshot());

async function open() {
  host = spawn(process.execPath, ['app/host.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: '0',
      AGENT_CROSSING_PROJECT: projectFile,
      AGENT_CROSSING_SLOTS: join(temp, 'slots'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [first] = await Promise.race([
    once(host.stdout, 'data'),
    once(host, 'exit').then(([code]) => {
      throw Error('Host exited ' + code);
    }),
  ]);
  origin = String(first).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADLESS === '1' });
  page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.goto(origin + '/games');
  await button('New Game').waitFor();
}
async function close() {
  await browser?.close();
  browser = null;
  if (host && host.exitCode === null && host.signalCode === null) {
    const exit = once(host, 'exit');
    host.kill();
    await exit;
  }
  host = null;
}
async function view() {
  await page.waitForURL(/\/play\?slot=/);
  await page.waitForFunction(() => !!window.__playStats?.snapshot()?.width);
  await page.bringToFront();
}
async function launch(name) {
  await button('New Game').click();
  await button('Start in ' + name).click();
  await view();
  return new URL(page.url()).searchParams.get('slot');
}
async function readSlot(id) {
  const response = await fetch(origin + '/api/slots/' + id);
  assert.ok(response.ok, 'Readable slot ' + id);
  return (await response.json()).game;
}
async function save() {
  const put = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/api/slots/'));
  await button('Save & Quit').click();
  const result = await put;
  assert.equal(result.status(), 200, await result.text());
  await button('Continue').waitFor();
}
async function coldContinue(id) {
  await close();
  await open();
  await button('Continue').click();
  await view();
  assert.equal(new URL(page.url()).searchParams.get('slot'), id);
}
async function loadCard(id) {
  const slots = await (await fetch(origin + '/api/slots')).json();
  const index = slots.findIndex((s) => s.id === id);
  assert.ok(index >= 0);
  await page.locator('.slot-card').nth(index).getByRole('button').click();
  await view();
  assert.equal(new URL(page.url()).searchParams.get('slot'), id);
}

try {
  await open();
  // Keep the save-order independent of creation order by loading the first slot again.
  const first = await launch('Alder Bay');
  await save();
  const second = await launch('Alder Bay');
  await save();
  const third = await launch('Garden Plaza');
  await save();
  const untouched = await Promise.all([readSlot(second), readSlot(third)]);
  await loadCard(first);
  await page.keyboard.down('d');
  const before = (await stats()).player;
  try {
    await page.waitForFunction((x) => window.__playStats.snapshot().player.x > x + 0.2, before.x);
  } finally {
    await page.keyboard.up('d');
  }
  await button('Notebook').click();
  await page.locator('[data-verb="equip"]').filter({ hasText: 'Watering can' }).click();
  await save();
  const walk = (await readSlot(first)).snapshot;
  assert.equal(walk.residents[0].mode, 'walking');
  assert.ok(walk.living.actors.player.held);
  assert.ok(walk.player.x > before.x);
  await coldContinue(first);
  const resumed = await stats();
  assert.equal(resumed.player.x, walk.player.x);
  await page.waitForFunction(() => window.__playStats.snapshot().mode === 'watering', null, {
    timeout: 120000,
  });
  await save();
  const midway = (await readSlot(first)).snapshot;
  const bedId = midway.residents[0].actionTarget;
  assert.ok(midway.residents[0].progress > 0 && midway.residents[0].progress < 1);
  assert.equal(midway.placements.find((p) => p.id === bedId).wet, false);
  await coldContinue(first);
  await page.waitForFunction(() => window.__playStats.snapshot().wet);
  await save();
  const complete = (await readSlot(first)).snapshot;
  const inventory = complete.living.actors[complete.residents[0].id].pockets;
  const uses = (pockets) => pockets.find((s) => s.definitionId === 'watering-can').durability;
  assert.equal(uses(inventory), uses(midway.living.actors[midway.residents[0].id].pockets) - 1);
  await coldContinue(first);
  assert.equal((await stats()).wet, true);
  await save();
  const again = (await readSlot(first)).snapshot;
  assert.equal(uses(again.living.actors[again.residents[0].id].pockets), uses(inventory));
  for (const [i, id] of [second, third].entries()) {
    const other = await readSlot(id);
    assert.deepEqual(other.snapshot, untouched[i].snapshot);
    await loadCard(id);
    assert.equal((await stats()).wet, false);
    await page.goto(origin + '/games');
    await button('Continue').waitFor();
  }
  const old = await readSlot(first);
  const lines = [
    'Have you seen the square planter?',
    'I brought my can this morning.',
    'See you at the market.',
  ];
  await page.goto(origin + '/backstage');
  await page.locator('[data-action="tab"][data-id="characters"]').click();
  await page.locator('[data-action="character"][data-id="robin"]').first().click();
  await page.locator('[data-field="dialogue"]').fill(lines.join('\n'));
  const edit = page.waitForResponse(
    (r) => r.url().endsWith('/api/project') && r.request().method() === 'PUT',
  );
  await page.locator('[data-action="save"]').click();
  const edited = await edit;
  assert.equal(edited.status(), 200, await edited.text());
  await page.goto(origin + '/games');
  const fourth = await launch('Alder Bay');
  const next = await readSlot(fourth);
  assert.notEqual(next.templateRevision, old.templateRevision);
  assert.deepEqual(next.project.characters.find((c) => c.id === 'robin').dialogue, lines);
  assert.deepEqual((await readSlot(first)).project, old.project);
  // Beat the gardener to the square planter using the same tool and target.
  await button('Notebook').click();
  await page.locator('[data-verb="equip"]').filter({ hasText: 'Watering can' }).click();
  await button('Notebook').click();
  await button('Places').click();
  await page.locator('[data-destination="square-planter"]').click();
  await page.waitForFunction(() => window.__playStats.snapshot().playerMode === 'idle');
  await button('Notebook').click();
  await page.locator('[data-verb="water"][data-target="square-planter"]').click();
  await page.waitForFunction(() => window.__playStats.snapshot().playerMode === 'watering');
  if (process.env.WATERING_SCREENSHOT) await page.screenshot({ path: process.env.WATERING_SCREENSHOT });
  await page.waitForFunction(() => window.__playStats.snapshot().wet);
  await save();
  const playerProof = (await readSlot(fourth)).snapshot;
  assert.equal(playerProof.player.lastOutcome.action, 'water');
  assert.equal(playerProof.player.lastOutcome.status, 'completed');
  await coldContinue(fourth);
  const prompt = page.locator('.speak-prompt');
  await prompt.waitFor({ timeout: 120000 });
  await prompt.click();
  const chat = page.locator('.conversation');
  await chat.getByText(lines[0], { exact: true }).waitFor();
  await chat.getByRole('button').click();
  await chat.getByText(lines[1], { exact: true }).waitFor();
  await save();
  await coldContinue(fourth);
  const resumedChat = page.locator('.conversation');
  await resumedChat.getByText(lines[1], { exact: true }).waitFor();
  await page.keyboard.press('e');
  await resumedChat.getByText(lines[2], { exact: true }).waitFor();
  await resumedChat.getByRole('button').click();
  await resumedChat.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log(
    'Three independent slots, a revised fourth template, cold walking, watering and completion checkpoints, and player watering passed.',
  );
} finally {
  await close();
  await rm(temp, { recursive: true, force: true });
}
