// Run against npm start with Chrome installed: node tests/desktop-audio.js
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const url = new URL('/audio-check', process.env.PLAZA_URL || 'http://127.0.0.1:4173');
  await page.route(url.href, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<button>Enable audio</button>' }),
  );
  await page.goto(url.href);
  await page.evaluate(async () => {
    const { createPlayAudio } = await import('/client/audio.js');
    // Insert a native signal meter immediately before the speaker output.
    // Headless Chrome can measure the rendered samples on a silent machine.
    class MeteredContext extends AudioContext {
      constructor() {
        super();
        window.audioContexts.push(this);
      }
      createGain() {
        const gain = super.createGain();
        const connect = gain.connect.bind(gain);
        gain.connect = (destination) => {
          if (destination !== this.destination) return connect(destination);
          const meter = this.createAnalyser();
          meter.fftSize = 2048;
          connect(meter);
          meter.connect(destination);
          window.meter = meter;
          return destination;
        };
        return gain;
      }
    }
    window.audioContexts = [];
    window.AudioContext = MeteredContext;
    window.audio = createPlayAudio(1);
    document.querySelector('button').onclick = () => window.audio.unlock();
  });
  assert.equal(await page.evaluate(() => window.audioContexts.length), 0);
  await page.getByRole('button', { name: 'Enable audio' }).click();
  await page.waitForFunction(() => window.audioContexts[0]?.state === 'running');
  const peaks = await page.evaluate(async () => {
    const world = { time: 0, player: { x: 0, y: 0, z: 0, moving: false }, residents: [], map: {} };
    const delay = (ms) => new Promise((done) => setTimeout(done, ms));
    async function peak(volume, trigger) {
      // Clear the prior cue and its signal-meter history before each observation.
      audio.setVolume(0);
      await delay(100);
      audio.setVolume(volume);
      await delay(100);
      await trigger();
      const samples = new Float32Array(meter.fftSize);
      let max = 0;
      const until = performance.now() + 440;
      do {
        meter.getFloatTimeDomainData(samples);
        for (const value of samples) max = Math.max(max, Math.abs(value));
        await delay(10);
      } while (performance.now() < until);
      return max;
    }
    const full = await peak(1, () => audio.preview());
    const quarter = await peak(0.25, () => audio.preview());
    const muted = await peak(0, () => audio.preview());
    world.player.moving = true;
    const step = await peak(1, () => audio.update(world, 1 / 60));
    world.time = 2;
    const paused = await peak(1, () => audio.update(world, 0));
    world.player.moving = false;
    world.residents = [{ x: 1, y: 0, z: 0, mode: 'watering' }];
    const nearby = await peak(1, () => audio.update(world, 1 / 60));
    world.time++;
    world.residents[0].x = 30;
    const distant = await peak(1, () => audio.update(world, 1 / 60));
    audio.dispose();
    return { full, quarter, muted, step, paused, nearby, distant };
  });
  assert.ok(peaks.full > 0.1);
  assert.ok(Math.abs(peaks.quarter / peaks.full - 0.25) < 0.02);
  assert.equal(peaks.muted, 0);
  assert.ok(peaks.step > 0.05);
  assert.equal(peaks.paused, 0);
  assert.ok(peaks.nearby > 0.03);
  assert.equal(peaks.distant, 0);
  await page.waitForFunction(() => audioContexts.length === 1 && audioContexts[0].state === 'closed');
  console.log('Master-output peak amplitudes', peaks);
} finally {
  await browser.close();
}
