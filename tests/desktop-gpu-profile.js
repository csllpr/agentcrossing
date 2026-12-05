// Against a running host: node tests/desktop-gpu-profile.js [--1080p] [--beach-views] [--pier-view] [--planar]
// Stationary GPU render time. Use desktop-profile.js for moving-route browser frame intervals.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { profileSize } from './profile-size.js';
import { stageWaterView } from './beach-view.js';

async function measureGpu() {
  const { Scene } = await import('/node_modules/three/build/three.module.js');
  const canvas = document.querySelector('canvas.world-canvas');
  const gl = canvas.getContext('webgl2');
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!timer) return { gpuTiming: 'unavailable', reason: 'Timer extension unavailable' };

  const target = timer.TIME_ELAPSED_EXT;
  const pending = [], samples = [];
  let active, reflectionPasses, frame = 0, timerId, lost;
  let reflectionTarget = null;
  const { onBeforeRender, onAfterRender } = Scene.prototype;
  try {
    return await new Promise((resolve) => {
      lost = () => resolve({ gpuTiming: 'unavailable', reason: 'WebGL context lost' });
      timerId = setTimeout(() => resolve({ gpuTiming: 'unavailable', reason: 'GPU query timed out' }), 30000);
      canvas.addEventListener('webglcontextlost', lost);

      // The outer scene hooks bracket shadows, the nested water capture, and the main colour draw.
      Scene.prototype.onBeforeRender = function (renderer, scene, camera, ...args) {
        onBeforeRender.call(this, renderer, scene, camera, ...args);
        if (renderer.domElement !== canvas) return;
        if (camera.userData.waterReflection) {
          if (!reflectionTarget) {
            const { width, height } = renderer.getRenderTarget();
            reflectionTarget = { width, height };
          }
          if (active) reflectionPasses++;
          return;
        }
        const ready = [];
        while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
          const { query, reflectionPasses } = pending.shift();
          ready.push({ ns: gl.getQueryParameter(query, gl.QUERY_RESULT), reflectionPasses });
          gl.deleteQuery(query);
        }
        if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          for (const { query } of pending) gl.deleteQuery(query);
          pending.length = 0;
          return;
        }
        if (ready.some(({ ns }) => !Number.isFinite(ns) || ns <= 0)) {
          resolve({ gpuTiming: 'unavailable', reason: 'Invalid elapsed time' });
          return;
        }
        samples.push(...ready);
        if (samples.length >= 120) {
          const batch = samples.slice(0, 120);
          const sorted = batch.map(({ ns }) => ns).sort((a, b) => a - b);
          const msAt = (q) => sorted[Math.ceil(q * sorted.length) - 1] / 1e6;
          const timedReflectionPasses = [...new Set(batch.map((sample) => sample.reflectionPasses))];
          resolve({ samples: batch.length, gpuP50Ms: msAt(0.5), gpuP95Ms: msAt(0.95), timedReflectionPasses, reflectionTarget });
          return;
        }
        if (++frame % 2) return;
        reflectionPasses = 0;
        active = gl.createQuery();
        if (active) gl.beginQuery(target, active);
        if (!active || gl.getQuery(target, gl.CURRENT_QUERY) !== active) {
          if (active) gl.deleteQuery(active);
          active = null;
          resolve({ gpuTiming: 'unavailable', reason: 'Could not start GPU query' });
        }
      };
      Scene.prototype.onAfterRender = function (renderer, scene, camera) {
        onAfterRender.call(this, renderer, scene, camera);
        if (renderer.domElement === canvas && !camera.userData.waterReflection && active) {
          gl.endQuery(target);
          pending.push({ query: active, reflectionPasses });
          active = null;
        }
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
    for (const { query } of pending) gl.deleteQuery(query);
  }
}

const planar = process.argv.includes('--planar');
const size = profileSize(process.argv.includes('--1080p'));
const poses = [];
if (process.argv.includes('--beach-views')) {
  poses.push(['cockle-beach', 'town'], ['cockle-beach', 'first-person']);
}
if (process.argv.includes('--pier-view')) poses.push(['harbour-landing', 'first-person']);
const cases = poses.length
  ? poses.flatMap(([start, view]) => [720, 1080].map((minute) => ['alder-bay', start, true, view, minute]))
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
      let pose;
      if (poses.length) {
        pose = await stageWaterView(page, url, view, timeOfDay, size, planar);
        // The Settings dialog pauses the world while Play continues rendering the captured frame.
        await page.getByRole('button', { name: 'Settings', exact: true }).evaluate((button) => button.click());
        await page.addStyleTag({ content: 'dialog[open], dialog[open]::backdrop { visibility: hidden }' });
        await page.clock.resume();
      } else {
        await page.addInitScript((settings) => {
          localStorage.setItem('agent-crossing.play-settings.v1', JSON.stringify(settings));
        }, { timeOfDay, timeScale: 0, shadows, view, planarReflections: planar });
        await page.goto(url.href);
        await page.waitForFunction(() => window.__playStats?.snapshot().drawCalls > 0);
      }
      await page.waitForTimeout(1700);
      const timing = await page.evaluate(measureGpu);
      const counters = await page.evaluate(() => {
        const { drawCalls, triangles, renderer, clockMinutes, shadows, time, settings, reflectionPasses } =
          window.__playStats.snapshot();
        const gl = document.querySelector('canvas.world-canvas').getContext('webgl2');
        const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
        return {
          drawCalls, triangles, renderer, width, height, clockMinutes, shadows, time,
          planarReflections: settings.planarReflections ?? false,
          reflectionPasses: reflectionPasses ?? 0,
        };
      });
      assert.equal(counters.planarReflections, planar, 'Water reflection setting did not apply');
      if (!planar || pose) {
        assert.equal(counters.reflectionPasses, Number(planar));
        if (timing.samples) {
          assert.deepEqual(timing.timedReflectionPasses, [Number(planar)], 'Unexpected reflection draws inside GPU query');
        }
      }
      assert.equal(counters.width, size.width, 'Unexpected WebGL drawing buffer width');
      assert.equal(counters.height, size.height, 'Unexpected WebGL drawing buffer height');
      if (pose) assert.ok(Math.abs(counters.time - pose.time) < 1e-6, 'Water view moved during profiling');
      console.log(JSON.stringify({ map, start, view, chrome: browser.version(), ...counters, ...timing }));
    } catch (error) {
      console.error(JSON.stringify({
        map, start, shadows, view, timeOfDay, planarReflections: planar,
        gpuTiming: 'unavailable', reason: error.message,
      }));
      process.exitCode = 1;
      if (!browser.isConnected()) break;
    } finally {
      if (!page.isClosed()) await page.close();
    }
  }
} finally {
  await browser.close();
}
