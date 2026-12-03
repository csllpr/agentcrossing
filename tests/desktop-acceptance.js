// Run with installed Google Chrome: node tests/desktop-acceptance.js
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { checkPlaySettings } from './play-settings-check.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const shipped = join(root, 'content/data/project.json');
const original = await readFile(shipped, 'utf8');
const originalTreeIds = JSON.parse(original)
  .maps[0].placements.filter((p) => p.assetId === 'tree')
  .map((p) => p.id);
const temp = await mkdtemp(join(tmpdir(), 'agent-crossing-desktop-'));
const file = join(temp, 'project.json');
await copyFile(shipped, file);
let host, browser, page;

async function openApplication() {
  host = spawn(process.execPath, ['app/host.js'], {
    cwd: root,
    env: { ...process.env, PORT: '0', AGENT_CROSSING_PROJECT: file },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [message] = await Promise.race([
    once(host.stdout, 'data'),
    once(host, 'exit').then(([code]) => {
      throw Error('Host exited ' + code);
    }),
  ]);
  const url = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert.ok(url, 'Local host should print its loopback URL');
  browser = await chromium.launch({ channel: 'chrome', headless: false });
  page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(7_000);
  page.on('pageerror', (error) => console.error('Client error:', error));
  await page.goto(url + '/backstage?map=garden-plaza');
}
async function closeApplication() {
  if (browser) {
    await browser.close();
    browser = null;
  }
  if (host && host.exitCode === null && host.signalCode === null) {
    const exited = once(host, 'exit');
    host.kill();
    await exited;
  }
  host = null;
}

const renamed = 'Mira';
const bedX = 4.2,
  bedZ = 3.3;
const action = (name, id) =>
  page.locator('[data-action="' + name + '"]' + (id ? '[data-id="' + id + '"]' : ''));
const field = (key) => page.locator('[data-field="' + key + '"]');
const snapshot = () => page.evaluate(() => window.__playStats.snapshot());
const marker = (id) => page.locator('[data-marker="' + id + '"]');
async function saveProject() {
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/api/project') && r.request().method() === 'PUT',
  );
  await action('save').click();
  assert.equal((await saved).status(), 200);
}
async function fillAndCommit(field, value) {
  await field.fill(String(value));
  await field.press('Tab');
}
async function verifyDisk() {
  const document = JSON.parse(await readFile(file, 'utf8'));
  const map = document.maps[0],
    resident = map.spawns[0];
  assert.equal(document.characters.find((c) => c.id === resident.characterId)?.name, renamed);
  const bed = map.placements.find((p) => p.id === resident.targetId);
  assert.deepEqual([bed.x, bed.z, bed.wet], [bedX, bedZ, false]);
  const ids = map.placements.filter((p) => p.assetId === 'tree').map((p) => p.id);
  assert.deepEqual(ids, [...originalTreeIds, 'tree-02']);
  return ids;
}

async function selected(id) {
  assert.equal(await page.locator('.bs-row.selected[data-action="select"]').getAttribute('data-id'), id);
  assert.equal(await page.locator('.bs-inspector .bs-title code').textContent(), id);
}

async function checkPlazaAxes() {
  await action('play').click();
  await page.locator('.activity-value').filter({ hasText: 'Heading to the flowers' }).waitFor();
  await page.bringToFront();
  const start = (await snapshot()).player;
  assert.equal(start.z, 2, 'Player should start on the east–west road centreline');

  // Cross the flower bed's X coordinate and exercise both ends of the usable road.
  // Short perpendicular moves and arrow-key equivalents run beside the west verge.
  const routes = [
    ['d', 'x', 10 - start.x, 90],
    ['a', 'x', -20, -90],
    ['ArrowRight', 'x', 1, 90],
    ['ArrowLeft', 'x', -0.5, -90],
    ['w', 'z', -0.75, 180],
    ['s', 'z', 0.75, 0],
    ['ArrowUp', 'z', -0.75, 180],
    ['ArrowDown', 'z', 0.75, 0],
  ];
  for (const [key, axis, displacement, heading] of routes) {
    const before = (await snapshot()).player;
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ axis, initial, displacement }) => {
          const travel = window.__playStats.snapshot().player[axis] - initial;
          return travel * Math.sign(displacement) >= Math.abs(displacement);
        },
        { axis, initial: before[axis], displacement },
        { timeout: 15_000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
    const after = (await snapshot()).player;
    const perpendicular = axis === 'x' ? 'z' : 'x';
    assert.equal(after[perpendicular], before[perpendicular], key + ' should have zero sideways drift');
    assert.equal(after.rotation, heading, key + ' should face the direction of travel');
    if (key === 'd') {
      console.log(
        `Held D from X ${start.x.toFixed(2)} to ${after.x.toFixed(2)} at constant Z ${after.z.toFixed(2)}.`,
      );
    }
  }
  console.log('WASD and all four arrow keys followed the authored map axes and corresponding headings.');
  await page.locator('.shell-bar a[data-mode="backstage"]').click();
  await marker('robin-spawn').waitFor();
}

const terrainEdits = [
  ['@ocean', 'seaLevel', -0.15],
  ['north-terrace', 'rise', 1.8],
  ['orchard-slope', 'rise', 1.8],
  ['east-river', 'width', 2.5],
  ['bank-road', 'name', 'Willow Lane'],
  ['plaza-bridge', 'z', 4.5],
];

async function editIsland() {
  for (const [id, property, value] of terrainEdits) {
    await action('select', id).click();
    await fillAndCommit(field(property), value);
  }
  await action('terrain-catalog').click();
  await action('add-feature', 'road').click();
  const added = await page.locator('.bs-inspector .bs-title code').textContent();
  await action('undo').click();
  assert.equal(await marker(added).count(), 0);
  await action('redo').click();
  await marker(added).waitFor();
  await action('remove').click();
  await saveProject();
  console.log(
    'Edited sea level, terrace, slope, river, road and bridge. Added a road, undid, redid and removed it.',
  );
}

async function walkTo(key, axis, target) {
  const direction = Math.sign(target - (await snapshot()).player[axis]);
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(
      ({ axis, target, direction }) => (window.__playStats.snapshot().player[axis] - target) * direction >= 0,
      { axis, target, direction },
    );
  } finally {
    await page.keyboard.up(key);
  }
  return (await snapshot()).player;
}

async function walkEditedIsland() {
  for (const [id, property, value] of terrainEdits) {
    await action('select', id).click();
    assert.equal(await field(property).inputValue(), String(value));
  }
  await action('play').click();
  await page.locator('canvas.world-canvas').waitFor();
  await page.waitForFunction(() => window.__playStats);
  await walkTo('d', 'x', 3);
  const hill = await walkTo('w', 'z', -6);
  assert.ok(Math.abs(hill.y - 3) < 0.01, 'The edited terrace stands 3 m above datum');
  await walkTo('s', 'z', 2);
  await walkTo('d', 'x', 6);
  const start = await snapshot();
  await page.keyboard.down('d');
  try {
    await page.waitForFunction((t) => window.__playStats.snapshot().time > t + 1.3, start.time);
  } finally {
    await page.keyboard.up('d');
  }
  assert.ok((await snapshot()).player.x < 6.6, 'The river blocks the road after the bridge moves');
  await walkTo('s', 'z', 4.5);
  const deck = await walkTo('d', 'x', 7.8);
  assert.equal(deck.y, 1.2);
  await walkTo('d', 'x', 10);
  await page.locator('.shell-bar a[data-mode="backstage"]').click();
  await marker('robin-spawn').waitFor();
  console.log(
    'Restart recovered all six terrain edits. Climbed the raised terrace, stopped at the river and crossed on the moved bridge.',
  );
}

async function editPlaza() {
  await marker('robin-spawn').click();
  await selected('robin-spawn');
  await action('character', 'robin').click();
  await fillAndCommit(field('name'), renamed);
  await page.getByText('Unsaved changes', { exact: true }).waitFor();
  await saveProject();
  console.log('1. Renamed stable character robin to Mira via the spawn inspector and saved.');

  await action('tab', 'maps').click();
  await selected('robin-spawn');
  await fillAndCommit(field('x'), -2);
  await fillAndCommit(field('z'), 0.9);
  await page.locator('.bs-row[data-id="bed-01"]').click();
  await fillAndCommit(field('x'), bedX);
  await fillAndCommit(field('z'), bedZ);
  await action('catalog').click();
  await action('add', 'tree').click();
  await selected('tree-02');
  await action('undo').click();
  assert.equal(await marker('tree-02').count(), 0);
  await action('redo').click();
  await selected('tree-02');
  await marker('tree-02').waitFor();
  await saveProject();
  const treeIds = await verifyDisk();
  console.log('2. Moved spawn Z to 0.9 and bed to (4.2, 3.3). Placed tree-02, verified undo/redo, saved.');

  for (const id of treeIds) {
    await action('asset', 'tree').click();
    if (id === treeIds[0]) {
      const preview = page.locator('.asset-orbit canvas');
      await preview.waitFor();
      await page.getByText(/m · X\/Y\/Z/).waitFor();
      const room = await preview.boundingBox();
      const x = room.x + room.width * 0.5,
        y = room.y + room.height * 0.5;
      const before = await preview.screenshot();
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 65, y - 20, { steps: 8 });
      await page.mouse.up();
      assert.ok(!(await preview.screenshot()).equals(before), 'Orbit should change the preview');
      await page.mouse.wheel(0, 180);
      await page.getByRole('button', { name: 'Reset view' }).click();
      assert.ok((await preview.screenshot()).equals(before), 'Reset should recover the original preview');
    }
    assert.deepEqual(
      await page
        .locator('[data-action="usage"][data-map="garden-plaza"]')
        .evaluateAll((rows) => rows.map((r) => r.dataset.id)),
      treeIds,
    );
    await page.locator('[data-action="usage"][data-map="garden-plaza"][data-id="' + id + '"]').click();
    await selected(id);
  }
  console.log('3. All tree usage links opened the correct map and selected their own instance.');
}

async function restartAndPlay() {
  await closeApplication();
  await openApplication();
  await walkEditedIsland();
  await marker('tree-01').waitFor();
  assert.equal(await marker('tree-02').count(), 1);
  await action('select', 'robin-spawn').click();
  await selected('robin-spawn');
  assert.equal(await field('z').inputValue(), '0.9');
  await action('character', 'robin').click();
  assert.equal(await field('name').inputValue(), renamed);
  await action('tab', 'maps').click();
  await page.locator('.bs-row[data-id="bed-01"]').click();
  await selected('bed-01');
  assert.equal(await field('x').inputValue(), String(bedX));
  assert.equal(await field('z').inputValue(), String(bedZ));
  assert.equal(await field('wet').isChecked(), false);
  await verifyDisk();
  console.log(
    '4. Restarted Chrome and the Node host. Name, spawn, bed transform and tree placements recovered.',
  );

  await action('play').click();
  const activity = page.locator('.activity-value');
  await activity.filter({ hasText: 'Heading to the flowers' }).waitFor();
  const start = await snapshot();
  assert.deepEqual([start.target.x, start.target.z, start.wet], [bedX, bedZ, false]);
  await page.bringToFront();
  await page.keyboard.down('d');
  try {
    await page.locator('.speak-prompt').waitFor({ state: 'visible' });
  } finally {
    await page.keyboard.up('d');
  }
  await page.keyboard.press('e');
  const dialogue = page.locator('.conversation');
  await dialogue.waitFor();
  assert.match(await dialogue.innerText(), /Mira/);
  const stopped = await snapshot();
  assert.equal(stopped.mode, 'talking');
  await page.waitForFunction((t) => window.__playStats.snapshot().time > t + 0.4, stopped.time);
  assert.deepEqual((await snapshot()).resident, stopped.resident);
  await dialogue.getByRole('button', { name: /Continue/ }).click();
  await dialogue.waitFor({ state: 'hidden' });
  await activity.filter({ hasText: 'Heading to the flowers' }).waitFor();
  await activity.filter({ hasText: 'Watering the flowers' }).waitFor({ timeout: 30_000 });
  await activity.filter({ hasText: 'Finished watering' }).waitFor({ timeout: 10_000 });
  const finish = await snapshot();
  assert.equal(finish.wet, true);
  assert.ok(Math.hypot(finish.resident.x - bedX, finish.resident.z - bedZ) < 2.1);
  console.log(
    '5. Walked from the side, talked to Mira en route, dismissed, observed resumed walking, watering and completion.',
  );

  await page.locator('.shell-bar a[data-mode="backstage"]').click();
  await field('wet').waitFor();
  await selected('bed-01');
  assert.equal(await field('wet').isChecked(), false);
  assert.equal(await field('x').inputValue(), String(bedX));
  assert.equal(await field('z').inputValue(), String(bedZ));
  await verifyDisk();
  console.log('6. Returned to bed-01, still selected, with initial wetness dry and saved transform intact.');
}

async function checkTown() {
  const { maps, defaultMapId } = JSON.parse(await readFile(file, 'utf8'));
  const town = maps.find((m) => m.id === defaultMapId);
  const site = town.testStarts.find((p) => p.id === 'foundry-field');
  const play = new URL('/play', page.url()).href;
  await page.goto(play);
  await page.getByRole('heading', { name: town.name, exact: true }).waitFor();
  await page.keyboard.press('m');
  const dialog = page.getByRole('dialog', { name: town.name });
  await dialog.waitFor();
  const paused = (await snapshot()).time;
  await page.waitForTimeout(200);
  assert.equal((await snapshot()).time, paused);
  await dialog.locator('button[data-start="east-orchard"]').click();
  await dialog.locator('.atlas-launch').click();
  await page.waitForFunction(() => window.__playStats?.snapshot().startId === 'east-orchard');
  await page.locator('.speak-prompt').waitFor({ state: 'visible' });
  await page.keyboard.press('e');
  await page.locator('.conversation').waitFor();
  assert.equal(await page.locator('.conversation strong').textContent(), 'Ellis');
  const conversation = (await snapshot()).residents;
  await page.waitForFunction((t) => window.__playStats.snapshot().time > t + 0.4, (await snapshot()).time);
  const after = (await snapshot()).residents;
  assert.equal(after.find((r) => r.id === 'ellis-spawn').mode, 'talking');
  assert.notEqual(
    after.find((r) => r.id === 'robin-spawn').x,
    conversation.find((r) => r.id === 'robin-spawn').x,
  );
  await page.keyboard.press('e');
  await page.keyboard.press('m');
  await dialog.waitFor();
  await dialog.locator('button[data-start="' + site.id + '"]').click();
  await dialog.getByRole('button', { name: 'Restart at ' + site.name, exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get('start') === site.id);
  await page.waitForFunction((id) => window.__playStats?.snapshot().startId === id, site.id);
  const first = await snapshot();
  assert.deepEqual([first.player.x, first.player.z], [site.x, site.z]);
  assert.equal(first.residents.length, town.spawns.length);
  await page.locator('.shell-bar [data-mode="backstage"]').click();
  await action('select', site.id).click();
  await action('build-here').click();
  await action('add', 'park-bench').click();
  const added = await page.locator('.bs-inspector .bs-title code').textContent();
  await action('undo').click();
  assert.equal(await marker(added).count(), 0);
  await action('redo').click();
  await saveProject();
  await action('select', site.id).click();
  await fillAndCommit(field('name'), 'Foundry playtest');
  await saveProject();
  await page.reload();
  await action('select', site.id).click();
  assert.equal(await field('name').inputValue(), 'Foundry playtest');
  await action('focus').click();
  await page.waitForFunction((id) => window.__playStats?.snapshot().startId === id, site.id);
  assert.equal((await snapshot()).player.x, site.x);
  assert.ok(
    JSON.parse(await readFile(file, 'utf8'))
      .maps.find((m) => m.id === town.id)
      .placements.some((p) => p.id === added),
  );
  console.log(
    '7. Opened the full town atlas, restarted at the build site, added a bench, saved a renamed test start and relaunched from it after reload.',
  );
}

try {
  await openApplication();
  console.log('Headed Google Chrome', browser.version());
  await checkPlazaAxes();
  await editIsland();
  await editPlaza();
  await restartAndPlay();
  await checkTown();
  await checkPlaySettings(page);
  assert.equal(await readFile(shipped, 'utf8'), original);
} finally {
  await closeApplication();
  await rm(temp, { force: true, recursive: true });
}
