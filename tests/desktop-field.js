// Run beside a local installation of Chrome. The authored village stays untouched.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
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
  const notebook = page.getByRole('dialog', { name: 'Town notebook' });
  async function walk(id) {
    await button('Notebook').click();
    await button('Places').click();
    await notebook.locator('[data-destination="life:' + id + '"]').click();
    assert.equal(
      await notebook.isVisible(),
      false,
      id + ' route: ' + (await page.locator('.guide-feedback').textContent()),
    );
    await page.waitForFunction(() => window.__playStats.snapshot().playerMode !== 'walking', null, {
      timeout: 90000,
    });
  }
  async function act(type, text) {
    await button('Notebook').click();
    let found = notebook.locator('[data-verb="' + type + '"]');
    if (text) found = found.filter({ hasText: text });
    await found.first().click();
    assert.equal(
      await notebook.isVisible(),
      false,
      type + ' result: ' + (await page.locator('.guide-feedback').textContent()),
    );
  }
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
    await button('Notebook').click();
    await button('Pockets').click();
    const thumbnails = notebook.locator('.pocket-row img.item-icon');
    assert.equal(await thumbnails.count(), 5);
    assert.ok(
      await thumbnails.evaluateAll((images) => images.every((i) => i.complete && i.naturalWidth === 72)),
    );
    assert.match(await notebook.textContent(), /◈Harbour caddy/);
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
    await button('Close').click();
    await act('pace', 'run');
    await walk('stream');
    await camera('First person');
    await act('equip', 'Harbour caddy');
    await capture('can-eye');
    await act('equip', 'Brook rod');
    await capture('rod-eye');
    await camera('Town view');
    await act('cast');
    await page.waitForTimeout(3100);
    await capture('fishing');
    await act('hook');
    await act('reel');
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
    await button('Notebook').click();
    await button('Journal').click();
    for (const name of ['Copper minnow', 'Mintwing moth', 'Pearl whelk'])
      assert.match(await notebook.textContent(), new RegExp(name));
    await button('Close').click();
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
