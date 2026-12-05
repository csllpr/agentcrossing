// Run against either checkout's disposable host. The output directory is required.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { profileSize } from './profile-size.js';
import { stageWaterView } from './beach-view.js';
import { chromium } from 'playwright-core';

const { values, positionals: [directory] } = parseArgs({
  options: { '1080p': { type: 'boolean' }, planar: { type: 'boolean' }, 'pier-view': { type: 'boolean' } },
  allowPositionals: true,
});
if (!directory) throw new Error('Usage: node tests/desktop-beach-captures.js [--1080p] [--planar] [--pier-view] <output-directory>');
const size = profileSize(values['1080p']);
const out = resolve(directory);
await mkdir(out, { recursive: true });
const url = new URL('/play?map=alder-bay', process.env.PLAZA_URL || 'http://127.0.0.1:4173');
const nearPier = values['pier-view'];
url.searchParams.set('start', nearPier ? 'harbour-landing' : 'cockle-beach');
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const records = {};
try {
  for (const [name, minute] of [['noon', 720], ['dusk', 1080], ['midnight', 0]]) {
    for (const view of nearPier ? ['first-person'] : ['town', 'first-person']) {
      const page = await browser.newPage({ viewport: size.viewport, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      const planar = values.planar ?? false;
      const pose = await stageWaterView(page, url, view, minute, size, planar);
      assert.equal(await page.evaluate(() => window.__playStats.snapshot().reflectionPasses ?? 0), Number(planar));
      const key = view + '-' + name;
      // Clip the rendered scene and omit the HUD so the full shoreline is visible.
      const clip = await page.locator('canvas.world-canvas').boundingBox();
      await page.screenshot({ clip, path: resolve(out, key + '.png'), style: '.play-hud { visibility: hidden }' });
      assert.deepEqual(errors, []);
      records[key] = pose;
      await page.close();
    }
  }
  await writeFile(resolve(out, 'poses.json'), JSON.stringify(records, null, 2) + '\n');
} finally {
  await browser.close();
}
