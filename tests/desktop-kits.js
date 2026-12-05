// Author a new arrival and service terms, then start that template through Games.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright-core';

const dir = await mkdtemp(join(tmpdir(), 'crossing-kits-'));
const file = join(dir, 'project.json');
await copyFile(new URL('../content/data/project.json', import.meta.url), file);
const host = spawn(process.execPath, ['app/host.js'], {
  env: { ...process.env, PORT: 0, AGENT_CROSSING_PROJECT: file, AGENT_CROSSING_SLOTS: join(dir, 'slots') },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const [message] = await Promise.race([once(host.stdout, 'data'), once(host, 'exit')]);
  const url = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch({ channel: 'chrome', headless: false });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  await page.goto(url + '/backstage?map=garden-plaza');
  await page.locator('[data-action=select][data-id=bed-01]').click();
  await page.getByRole('heading', { name: 'Water flowers', exact: true }).waitFor();
  const choose = (key, value) => page.locator('[data-appearance="' + key + '"]').selectOption(value);
  const pick = (action, id) => page.locator('[data-action="' + action + '"][data-id="' + id + '"]').click();
  await pick('select', 'house-01');
  const orbit = page.locator('.bs-preview canvas');
  const cottage = await orbit.screenshot();
  await choose('style', 'timber');
  await choose('roofColor', 'plum');
  assert.ok(!(await orbit.screenshot()).equals(cottage), 'House edits should change the live model preview');
  await button('Undo').click();
  assert.equal(await page.getByLabel('Roof color', { exact: true }).inputValue(), '');
  await button('Redo').click();
  await pick('select', '@player');
  await choose('headwear', 'beanie');
  await pick('tab', 'characters');
  await pick('character', 'robin');
  await choose('topStyle', 'cardigan');
  await pick('tab', 'maps');
  await pick('select', 'robin-spawn');
  assert.match(await page.locator('[data-appearance=topStyle] option:checked').textContent(), /Character default · Cardigan/);
  await choose('topColor', 'indigo');
  await pick('tab', 'assets');
  await pick('asset', 'watering-can');
  await choose('dyeColor', 'rose');
  await button('Game kits').click();
  const template = page.locator('[data-record=template]');
  await template.getByLabel('Town name').fill('Orchard school');
  await template.getByRole('button', { name: 'Apply template' }).click();
  const item = page.locator('[data-record=item]');
  await item.getByLabel('Item definition', { exact: true }).selectOption('apple');
  await item.getByLabel('Price in coins').fill('7');
  await item.getByLabel('Market opening stock').fill('9');
  await item.getByRole('button', { name: 'Apply item' }).click();
  const recipe = page.locator('[data-record=recipe]');
  await recipe.getByLabel('Recipe', { exact: true }).selectOption('dish');
  await recipe.getByLabel('Ingredients', { exact: false }).fill('unknown-item × 2');
  await recipe.getByRole('button', { name: 'Apply recipe' }).click();
  assert.match(await recipe.getByRole('status').textContent(), /ingredient/);
  await recipe.getByLabel('Ingredients', { exact: false }).fill('apple × 2');
  await recipe.getByRole('button', { name: 'Apply recipe' }).click();
  const writing = page.waitForResponse(
    (r) => r.url().endsWith('/api/project') && r.request().method() === 'PUT',
  );
  await button('Save changes').click();
  assert.equal((await writing).status(), 200);
  await page.goto(url + '/games');
  await button('Start in Orchard school').click();
  await page.waitForFunction(() => !!window.__playStats);
  const slot = new URL(page.url()).searchParams.get('slot');
  const { game } = await (await fetch(url + '/api/slots/' + slot)).json();
  assert.equal(game.template.name, 'Orchard school');
  assert.deepEqual(game.snapshot.living.recipes.dish.inputs, { apple: 2 });
  assert.equal(game.snapshot.living.items.apple.price, 7);
  assert.equal(game.snapshot.living.stock.apple, 9);
  const plaza = game.project.maps.find((map) => map.id === 'garden-plaza');
  assert.equal(plaza.player.appearance.headwear, 'beanie');
  assert.equal(plaza.placements.find((p) => p.id === 'house-01').appearance.roofColor, 'plum');
  assert.equal(plaza.spawns.find((p) => p.id === 'robin-spawn').appearance.topColor, 'indigo');
  assert.equal(game.project.assets.find((a) => a.id === 'watering-can').appearance.dyeColor, 'rose');
  assert.deepEqual(errors, []);
  console.log(
    'Appearance previews, asset dye, wardrobe inheritance, template and service edits passed through New Game.',
  );
} finally {
  await browser?.close();
  if (host.exitCode === null && host.signalCode === null) {
    const stopped = once(host, 'exit');
    host.kill();
    await stopped;
  }
  await rm(dir, { recursive: true, force: true });
}
