// Run against either checkout's disposable host. The output directory is required.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { wadeAtCockleBeach } from './beach-view.js';
import { chromium } from 'playwright-core';

if (!process.argv[2]) throw new Error('Usage: node tests/desktop-beach-captures.js <output-directory>');
const out = resolve(process.argv[2]);
await mkdir(out, { recursive: true });
const url = new URL('/play?map=alder-bay&start=cockle-beach', process.env.PLAZA_URL || 'http://127.0.0.1:4173');
const browser = await chromium.launch({ channel: 'chrome', headless: false });
const records = {};
try {
  for (const [name, minute] of [['noon', 720], ['dusk', 1080], ['midnight', 0]]) {
    for (const view of ['town', 'first-person']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      const pose = await wadeAtCockleBeach(page, url, view, minute);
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
