// With a local host: node tests/desktop-profile.js [--1080p] [--first-person] [--planar] [--high-lighting] [/tmp/plaza.png]
// The warm-up and measured runs use real keyboard events in a foreground desktop window.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { profileSize } from './profile-size.js';

const { values, positionals: [screenshot] } = parseArgs({
  options: {
    '1080p': { type: 'boolean' },
    'first-person': { type: 'boolean' },
    planar: { type: 'boolean', default: false },
    'high-lighting': { type: 'boolean', default: false },
  },
  allowPositionals: true,
});
const { width, height, viewport } = profileSize(values['1080p']);
const browser = await chromium.launch({ channel: 'chrome', headless: false });
try {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const view = values['first-person'] ? 'first-person' : 'town';
  await page.addInitScript((settings) => {
    localStorage.setItem('agent-crossing.play-settings.v1', JSON.stringify(settings));
  }, {
    view, planarReflections: values.planar,
    cottageBounce: values['high-lighting'], softShadows: values['high-lighting'],
    ambientOcclusion: values['high-lighting'], volumetricLighting: values['high-lighting'],
  });
  page.on('pageerror', (error) => console.error(error));
  const url = new URL('/play', process.env.PLAZA_URL || 'http://127.0.0.1:4173');
  if (process.env.MAP_ID) url.searchParams.set('map', process.env.MAP_ID);
  if (process.env.START_ID) url.searchParams.set('start', process.env.START_ID);
  await page.goto(url.href);
  const canvas = page.locator('canvas.world-canvas');
  await canvas.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const run = async () => {
    // Make the same four cardinal movements on every measured repetition.
    for (const [key, milliseconds] of [
      ['KeyD', 830],
      ['KeyW', 870],
      ['KeyD', 930],
      ['KeyS', 560],
    ]) {
      await page.keyboard.down(key);
      await page.waitForTimeout(milliseconds);
      await page.keyboard.up(key);
    }
  };
  const restart = async () => {
    const previous = await canvas.elementHandle();
    await page.keyboard.press('r');
    await page.waitForFunction((el) => !el.isConnected, previous);
    await canvas.waitFor();
    await page.waitForTimeout(650);
  };
  await page.waitForTimeout(1500);
  const reflectionPassesAtStart = await page.evaluate(() => window.__playStats.snapshot().reflectionPasses ?? 0);
  if (!values.planar || url.searchParams.get('start') === 'cockle-beach') {
    assert.equal(reflectionPassesAtStart, Number(values.planar), 'Unexpected reflection draws at the start of the walk');
  }
  await run();
  const intervals = [];
  for (let i = 0; i < 3; i++) {
    await restart();
    if (i === 0 && screenshot) await page.screenshot({ path: resolve(screenshot) });
    // Each restart gives Play a fresh interval buffer. Read its own animation frames during the walk.
    const from = await page.evaluate(() => window.__playStats.intervals.length);
    await run();
    const frames = await page.evaluate((from) => window.__playStats.intervals.slice(from + 1), from);
    assert.ok(frames.length, 'Play must keep rendering during the walk');
    intervals.push(...frames);
  }
  const platform = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  const rendering = await canvas.evaluate((canvas) => {
    const gl = canvas.getContext('webgl2');
    const { settings, reflectionPasses } = window.__playStats.snapshot();
    return {
      view: settings.view,
      highLighting: [settings.cottageBounce, settings.softShadows, settings.ambientOcclusion, settings.volumetricLighting].every(Boolean),
      planarReflections: settings.planarReflections ?? false,
      reflectionPassesAtEnd: reflectionPasses ?? 0,
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
      renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    };
  });
  assert.deepEqual([rendering.width, rendering.height], [width, height], 'Profile drawing buffer');
  assert.equal(rendering.view, view);
  assert.equal(rendering.planarReflections, values.planar);
  assert.equal(rendering.highLighting, values['high-lighting']);
  intervals.sort((a, b) => a - b);
  const elapsedMs = intervals.reduce((sum, interval) => sum + interval, 0);
  const percentile = (q) => Number(intervals[Math.ceil(intervals.length * q) - 1].toFixed(2));
  console.log(
    JSON.stringify(
      {
        chrome: browser.version(),
        ...rendering,
        reflectionPassesAtStart,
        webgl: platform.gpu.featureStatus.webgl,
        compositing: platform.gpu.featureStatus.gpu_compositing,
        samples: intervals.length,
        meanFps: Number((1000 * intervals.length / elapsedMs).toFixed(2)),
        intervalsOver25Ms: intervals.filter((interval) => interval > 25).length,
        medianMs: percentile(0.5),
        p95Ms: percentile(0.95),
        maxMs: percentile(1),
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
