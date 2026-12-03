// With the local host serving the unedited example: node tests/desktop-profile.js /tmp/plaza.png
// The warm-up and measured runs use real keyboard events in a foreground desktop window.
import { chromium } from 'playwright-core';
import { resolve } from 'node:path';

const browser = await chromium.launch({ channel: 'chrome', headless: false });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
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
  await run();
  const intervals = [];
  for (let i = 0; i < 3; i++) {
    await restart();
    if (i === 0 && process.argv[2]) await page.screenshot({ path: resolve(process.argv[2]) });
    await page.evaluate(() => {
      let last;
      window.profileIntervals = [];
      const sample = (time) => {
        if (last) window.profileIntervals.push(time - last);
        last = time;
        window.routeRequest = requestAnimationFrame(sample);
      };
      window.routeRequest = requestAnimationFrame(sample);
    });
    await run();
    intervals.push(
      ...(await page.evaluate(() => {
        cancelAnimationFrame(window.routeRequest);
        return window.profileIntervals;
      })),
    );
  }
  const platform = await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo');
  const rendering = await canvas.evaluate((canvas) => {
    const gl = canvas.getContext('webgl2');
    return {
      width: gl.drawingBufferWidth,
      height: gl.drawingBufferHeight,
      renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    };
  });
  intervals.sort((a, b) => a - b);
  const percentile = (q) => Number(intervals[Math.ceil(intervals.length * q) - 1].toFixed(2));
  console.log(
    JSON.stringify(
      {
        chrome: browser.version(),
        ...rendering,
        webgl: platform.gpu.featureStatus.webgl,
        compositing: platform.gpu.featureStatus.gpu_compositing,
        samples: intervals.length,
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
