// Headed 1080p comparison on a disposable host. Use --profile for whole-frame GPU queries.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { stageCottageLight } from './cottage-light-view.js';
import { measureGpu } from './measure-render-gpu.js';
import { profileSize } from './profile-size.js';

const { values, positionals: [folder] } = parseArgs({
  options: { profile: { type: 'boolean' }, case: { type: 'string' } }, allowPositionals: true,
});
if (!folder) throw Error('Usage: node tests/desktop-lighting-study.js <output-directory> [--profile] [--case name]');
const root = resolve(folder), base = process.env.PLAZA_URL || 'http://127.0.0.1:4173';
await mkdir(root, { recursive: true });
const features = ['cottageBounce', 'softShadows', 'ambientOcclusion', 'volumetricLighting'];
const combinations = { regular: [], high: features, 'ao-and-shadows': ['ambientOcclusion', 'softShadows'] };
const cases = [
  ['cottage-noon', 'garden-plaza', 'town', 720, ['regular', 'cottageBounce']],
  ['cottage-dusk', 'garden-plaza', 'first-person', 1080, ['regular', 'cottageBounce', 'high']],
  ['canopy', 'east-orchard', 'town', 720, ['regular', 'softShadows']],
  ['market', 'market-square', 'town', 720, ['regular', 'ambientOcclusion', 'high']],
  ['hall', 'market-square', 'first-person', 720, ['regular', 'ambientOcclusion', 'ao-and-shadows']],
  ['paving', 'market-square', 'first-person', 720, ['ao-and-shadows']],
  ['orchard-sunrise', 'east-orchard', 'first-person', 420, ['regular', 'volumetricLighting', 'high']],
];
if (values.case) assert.ok(cases.some(([id]) => id === values.case), 'Unknown lighting case');
const browser = await chromium.launch({ channel: 'chrome', headless: false });
try {
  for (const [id, start, view, minute, modes] of cases) {
    if (values.case && values.case !== id) continue;
    const page = await browser.newPage({ viewport: profileSize(true).viewport, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    let pose;
    if (start === 'garden-plaza') {
      pose = await stageCottageLight(page, base, { view, minute });
    } else {
      await page.addInitScript((settings) => {
        localStorage.setItem('agent-crossing.play-settings.v1', JSON.stringify(settings));
      }, { view, timeScale: 0, timeOfDay: minute });
      await page.clock.install({ time: new Date('2026-12-05T00:00:00Z') });
      await page.clock.pauseAt(new Date('2026-12-05T00:01:00Z'));
      await page.goto(new URL('/play?map=alder-bay&start=' + start, base).href);
      const deadline = performance.now() + 15000;
      while (!await page.evaluate(() => !!window.__playStats)) {
        assert.ok(performance.now() < deadline, 'Play did not start: ' + errors.join('\n'));
        await delay(50);
      }
      for (let i = 0; i < 5; i++) await page.clock.fastForward(125);
      if (id === 'hall' || id === 'paving') {
        await page.mouse.move(900, 500);
        await page.mouse.down();
        await page.mouse.move(523, id === 'paving' ? 647 : 453);
        await page.mouse.up();
        await page.clock.fastForward(125);
      }
      pose = await page.evaluate(() => window.__playStats.snapshot());
    }
    await page.getByRole('button', { name: 'Settings', exact: true }).evaluate((b) => b.click());
    await page.addStyleTag({ content: '.play-hud, dialog[open], dialog[open]::backdrop { visibility: hidden }' });
    await page.clock.resume();
    const runs = [];
    for (let round = 0; round < (values.profile ? 3 : 1); round++) {
      for (const mode of round % 2 ? [...modes].reverse() : modes) {
        const enabled = combinations[mode] ?? [mode];
        await page.evaluate(({ enabled, features }) => {
          for (const key of features) {
            const box = document.querySelector('.play-settings input[name="' + key + '"]');
            if (box.checked !== enabled.includes(key)) box.click();
          }
        }, { enabled, features });
        await page.waitForTimeout(550);
        const timing = values.profile ? await page.evaluate(measureGpu) : {};
        const s = await page.evaluate(() => window.__playStats.snapshot());
        assert.deepEqual(s.camera, pose.camera);
        assert.deepEqual(s.player, pose.player);
        assert.equal(s.time, pose.time);
        assert.equal(s.clockMinutes, minute);
        for (const key of features) assert.equal(s.settings[key], enabled.includes(key));
        const canvas = page.locator('canvas.world-canvas');
        const gl = await canvas.evaluate((c) => {
          const ctx = c.getContext('webgl2');
          return [ctx.drawingBufferWidth, ctx.drawingBufferHeight, ctx.getError(), ctx.isContextLost()];
        });
        assert.deepEqual(gl, [1920, 1080, 0, false]);
        assert.deepEqual(errors, []);
        if (values.profile) assert.equal(timing.samples, 120, JSON.stringify(timing));
        if (round === 0) await page.screenshot({ clip: await canvas.boundingBox(), path: resolve(root, id + '-' + mode + '.png') });
        runs.push({ mode, round: round + 1, draws: s.drawCalls, triangles: s.triangles, ...timing });
      }
    }
    const { time, clockMinutes, location, player, camera, width, height, renderer } = pose;
    await writeFile(resolve(root, id + '.json'), JSON.stringify({
      chrome: browser.version(), start, time, clockMinutes, location, player, camera, width, height, renderer, runs,
    }, null, 2) + '\n');
    console.log(id + ' verified ' + runs.length + ' matched renders.');
    await page.close();
  }
} finally {
  await browser.close();
}
