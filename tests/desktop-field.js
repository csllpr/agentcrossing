// Run beside a local installation of Chrome. The authored village stays untouched.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { playerControls } from './player-controls.js';
import { chromium } from 'playwright-core';

const temp = await mkdtemp(join(tmpdir(), 'crossing-field-'));
const doc = JSON.parse(await readFile(new URL('../content/data/project.json', import.meta.url)));
doc.lifeKit ??= {};
doc.lifeKit.items = {
  ...doc.lifeKit.items,
  'harbour-can': {
    id: 'harbour-can',
    name: 'Harbour caddy',
    icon: '◈',
    price: 8,
    durability: 4,
    actions: ['water'],
    appearanceAssetId: 'watering-can',
  },
};
for (const map of doc.maps)
  map.player.starterKit = ['rod', 'net', 'swimwear', 'apple', 'watering-can', 'harbour-can'];
const file = join(temp, 'village.json');
await writeFile(file, JSON.stringify(doc));
const host = spawn(process.execPath, ['app/host.js'], {
  env: { ...process.env, PORT: '0', AGENT_CROSSING_PROJECT: file, AGENT_CROSSING_SLOTS: join(temp, 'slots') },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const url = String((await once(host.stdout, 'data'))[0]).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADLESS === '1' });
  const page = await browser.newPage({ viewport: { width: 1120, height: 760 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(18000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const { openPanel, go, act } = playerControls(page);
  const walk = (id) => go('life:' + id);
  async function camera(name) {
    await button('Settings').click();
    await page.getByRole('radio', { name, exact: true }).check();
    await button('Done').click();
  }
  for (const map of doc.maps) {
    const capture = async (suffix) => {
      if (!process.env.CROSSING_CAPTURES) return;
      await mkdir(process.env.CROSSING_CAPTURES, { recursive: true });
      await page.screenshot({
        path: join(process.env.CROSSING_CAPTURES, map.id + '-' + suffix + '.jpg'),
        quality: 85,
      });
    };
    await page.goto(url + '/play?map=' + map.id);
    await page.waitForFunction(() => !!window.__playStats);
    await button('Settings').click();
    await button('Debug menu').click();
    const debug = page.getByRole('dialog', { name: 'Debug menu' });
    await debug.getByLabel('Choose who acts').waitFor();
    await debug.getByRole('button', { name: 'Trace', exact: true }).click();
    await debug.locator('pre').waitFor();
    assert.ok((await debug.locator('pre').innerText()).trim());
    await page.keyboard.press('Escape');
    await debug.waitFor({ state: 'hidden' });
    await page.keyboard.press('i');
    const pockets = page.getByRole('dialog', { name: 'Pockets', exact: true });
    await pockets.waitFor();
    const before = await page.evaluate(() => window.__playStats.snapshot().time);
    await page.keyboard.press('w');
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => window.__playStats.snapshot().time), before);
    assert.equal(await pockets.getByLabel('Choose who acts').count(), 0);
    const thumbnails = pockets.locator('[data-pocket-instance] img.item-icon');
    assert.equal(await thumbnails.count(), 5);
    assert.ok(
      await thumbnails.evaluateAll((images) => images.every((i) => i.complete && i.naturalWidth === 72)),
    );
    const custom = pockets.locator('[data-pocket-instance]').filter({ hasText: 'Harbour caddy' });
    assert.match(await custom.textContent(), /◈/);
    await capture('pockets');
    const illustrations = await page.evaluate(async () => {
      const { lifeItems } = await import('/content/living.js');
      const { itemIconURL } = await import('/client/item-icons.js');
      const images = Object.values(lifeItems).map(itemIconURL);
      return {
        count: images.length,
        unique: new Set(images).size,
        drawn: images.every((url) => url?.startsWith('data:image/png;')),
      };
    });
    assert.equal(illustrations.count, illustrations.unique);
    assert.ok(illustrations.drawn);
    await page.keyboard.press('Escape');
    await act('pace', 'run');
    await walk('stream');
    await camera('First person');
    await act('equip', 'Harbour caddy');
    await capture('can-eye');
    await act('equip', 'Brook rod');
    await capture('rod-eye');
    await camera('Town view');
    await act('cast');
    const nearby = page.locator('.nearby-action');
    await nearby.filter({ hasText: 'Hook now' }).waitFor();
    await capture('fishing');
    await page.keyboard.press('x');
    await nearby.filter({ hasText: 'Reel in the minnow' }).click();
    await act('equip', 'River suit');
    await capture('river-suit');
    await act('swim');
    await act('dive');
    await camera('First person');
    await page.waitForTimeout(1200);
    await capture('river');
    await act('catch', 'whelk');
    await act('surface');
    await camera('Town view');
    await walk('meadow');
    await act('equip', 'Butterfly net');
    await act('swing');
    await act('catch', 'net');
    await walk('museum');
    for (const specimen of ['minnow', 'moth', 'whelk']) await act('donate', specimen);
    await capture('museum');
    const journal = await openPanel('Journal');
    for (const name of ['Copper minnow', 'Mintwing moth', 'Pearl whelk'])
      assert.match(await journal.locator('.pb-specimen').filter({ hasText: name }).innerText(), /On display/);
    await page.keyboard.press('Escape');
    console.log(map.name + ' caught and donated a minnow, mintwing moth and pearl whelk.');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (host.exitCode === null && host.signalCode === null) {
    const end = once(host, 'exit');
    host.kill();
    await end;
  }
  await rm(temp, { recursive: true, force: true });
}
