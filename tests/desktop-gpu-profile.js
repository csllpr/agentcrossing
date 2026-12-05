// Against a running host: PLAZA_URL=http://127.0.0.1:4173 node tests/desktop-gpu-profile.js
// Stationary GPU render time. Use desktop-profile.js for moving-route browser frame intervals.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { profileSize } from './profile-size.js';
import { wadeAtCockleBeach } from './beach-view.js';

async function measureGpu() {
  const { Scene } = await import('/node_modules/three/build/three.module.js');
  const canvas = document.querySelector('canvas.world-canvas');
  const gl = canvas.getContext('webgl2');
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!timer) return { gpuTiming: 'unavailable', reason: 'Timer extension unavailable' };

  const target = timer.TIME_ELAPSED_EXT;
  const pending = [], samples = [];
  let active, frame = 0, timerId, lost;
  const { onBeforeRender, onAfterRender } = Scene.prototype;
  try {
    return await new Promise((resolve) => {
      lost = () => resolve({ gpuTiming: 'unavailable', reason: 'WebGL context lost' });
      timerId = setTimeout(() => resolve({ gpuTiming: 'unavailable', reason: 'GPU query timed out' }), 30000);
      canvas.addEventListener('webglcontextlost', lost);

      // Play submits one scene per frame. The Three.js scene hooks enclose its shadow and colour draws.
      Scene.prototype.onBeforeRender = function (renderer, ...args) {
        onBeforeRender.call(this, renderer, ...args);
        if (renderer.domElement !== canvas) return;
        const ready = [];
        while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
          const query = pending.shift();
          ready.push(gl.getQueryParameter(query, gl.QUERY_RESULT));
          gl.deleteQuery(query);
        }
        if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          for (const query of pending) gl.deleteQuery(query);
          pending.length = 0;
          return;
        }
        if (ready.some((ns) => !Number.isFinite(ns) || ns <= 0)) {
          resolve({ gpuTiming: 'unavailable', reason: 'Invalid elapsed time' });
          return;
        }
        samples.push(...ready);
        if (samples.length >= 120) {
          const sorted = samples.slice(0, 120).sort((a, b) => a - b);
          const msAt = (q) => sorted[Math.ceil(q * sorted.length) - 1] / 1e6;
          resolve({ samples: sorted.length, gpuP50Ms: msAt(0.5), gpuP95Ms: msAt(0.95) });
          return;
        }
        if (++frame % 2) return;
        active = gl.createQuery();
        if (active) gl.beginQuery(target, active);
        if (!active || gl.getQuery(target, gl.CURRENT_QUERY) !== active) {
          if (active) gl.deleteQuery(active);
          active = null;
          resolve({ gpuTiming: 'unavailable', reason: 'Could not start GPU query' });
        }
      };
      Scene.prototype.onAfterRender = function (renderer, ...args) {
        if (renderer.domElement === canvas && active) {
          gl.endQuery(target);
          pending.push(active);
          active = null;
        }
        onAfterRender.call(this, renderer, ...args);
      };
    });
  } finally {
    clearTimeout(timerId);
    canvas.removeEventListener('webglcontextlost', lost);
    Scene.prototype.onBeforeRender = onBeforeRender;
    Scene.prototype.onAfterRender = onAfterRender;
    if (active && !gl.isContextLost()) {
      gl.endQuery(target);
      gl.deleteQuery(active);
    }
    for (const query of pending) gl.deleteQuery(query);
  }
}

const size = profileSize(process.argv.includes('--1080p'));
const matchedBeachViews = process.argv.includes('--beach-views');
const cases = matchedBeachViews
  ? ['town', 'first-person'].flatMap((view) =>
      [720, 1080].map((minute) => ['alder-bay', 'cockle-beach', true, view, minute]))
  : [
      ['alder-bay', 'market-square', true],
      ['alder-bay', 'market-square', false],
      ['alder-bay', 'cockle-beach', true],
      ['garden-plaza', null, true],
    ];

const browser = await chromium.launch({ channel: 'chrome', headless: false });
try {
  for (const [map, start, shadows, view = 'town', timeOfDay = 720] of cases) {
    const page = await browser.newPage({ viewport: size.viewport, deviceScaleFactor: 1 });
    try {
      const url = new URL('/play', process.env.PLAZA_URL || 'http://127.0.0.1:4173');
      url.searchParams.set('map', map);
      if (start) url.searchParams.set('start', start);
      if (matchedBeachViews) {
        await wadeAtCockleBeach(page, url, view, timeOfDay, size);
        // The Settings dialog pauses the world while Play continues rendering the captured frame.
        await page.getByRole('button', { name: 'Settings', exact: true }).evaluate((button) => button.click());
        await page.addStyleTag({ content: 'dialog[open], dialog[open]::backdrop { visibility: hidden }' });
        await page.clock.resume();
      } else {
        await page.addInitScript((settings) => {
          localStorage.setItem('agent-crossing.play-settings.v1', JSON.stringify(settings));
        }, { timeOfDay, timeScale: 0, shadows, view });
        await page.goto(url.href);
        await page.waitForFunction(() => window.__playStats?.snapshot().drawCalls > 0);
      }
      await page.waitForTimeout(1700);
      const timing = await page.evaluate(measureGpu);
      const counters = await page.evaluate(() => {
        const { drawCalls, triangles, renderer, clockMinutes, shadows, time } = window.__playStats.snapshot();
        const gl = document.querySelector('canvas.world-canvas').getContext('webgl2');
        const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
        return { drawCalls, triangles, renderer, width, height, clockMinutes, shadows, time };
      });
      assert.equal(counters.width, size.width, 'Unexpected WebGL drawing buffer width');
      assert.equal(counters.height, size.height, 'Unexpected WebGL drawing buffer height');
      if (matchedBeachViews && Math.abs(counters.time - 2) > 1e-6) throw new Error('Beach pose moved during profiling');
      console.log(JSON.stringify({ map, start, view, chrome: browser.version(), ...counters, ...timing }));
    } catch (error) {
      console.error(JSON.stringify({ map, start, shadows, view, timeOfDay, gpuTiming: 'unavailable', reason: error.message }));
      process.exitCode = 1;
      if (!browser.isConnected()) break;
    } finally {
      if (!page.isClosed()) await page.close();
    }
  }
} finally {
  await browser.close();
}
