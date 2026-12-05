import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { profileSize } from './profile-size.js';

export async function stageWaterView(page, url, view, minute, size = profileSize(), planarReflections = false) {
  await page.addInitScript(({ view, minute, planarReflections }) => {
    localStorage.setItem('agent-crossing.play-settings.v1', JSON.stringify({ view, timeScale: 0, timeOfDay: minute, planarReflections }));
  }, { view, minute, planarReflections });
  // Freeze before boot. Advancing the same number of browser frames fixes waves and actor poses.
  await page.clock.install({ time: new Date('2026-12-05T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-05T00:01:00Z'));
  await page.goto(url.href);
  // Poll on Node time so the game's virtual clock can stay stopped while assets load.
  const deadline = performance.now() + 15000;
  while (!await page.evaluate(() => !!window.__playStats)) {
    assert.ok(performance.now() < deadline, 'Play did not start at ' + url.searchParams.get('start'));
    await delay(50);
  }
  // Play caps a long animation interval at 100 ms and advances the sim in 1/60 s steps.
  // One RAF per 125 ms jump gives an exact six ticks, independent of page load / vsync phase.
  const advance = async (count) => {
    for (let frame = 0; frame < count; frame++) await page.clock.fastForward(125);
  };
  const walk = async (key, frames) => {
    await page.keyboard.down(key);
    await advance(frames);
    await page.keyboard.up(key);
  };
  await advance(3);
  const nearPier = url.searchParams.get('start') === 'harbour-landing';
  if (nearPier) {
    assert.equal(view, 'first-person');
    // Walk off the deck, along the quay, then onto the bank facing the side of the pier.
    await walk('KeyS', 18);
    await walk('KeyA', 24);
    await walk('KeyW', 24);
    await page.mouse.move(600, 550);
    await page.mouse.down();
    await page.mouse.move(1045, 590);
    await page.mouse.up();
  } else {
    // From the dry-sand start, wade west in both lenses to the same shelf.
    await walk(view === 'town' ? 'KeyA' : 'KeyW', 14);
  }
  await advance(3);
  const { time, camera, player, clockMinutes, settings, width, height } =
    await page.evaluate(() => window.__playStats.snapshot());
  assert.ok(Math.abs(time - (nearPier ? 7.2 : 2)) < 1e-6);
  if (nearPier) {
    assert.ok(Math.hypot(player.x - 5.29, player.z - 36.44) < 0.01);
  } else {
    assert.equal(player.terrain, 'shallows');
  }
  assert.equal(clockMinutes, minute);
  assert.equal(camera.type, view === 'town' ? 'OrthographicCamera' : 'PerspectiveCamera');
  assert.equal(width, size.width);
  assert.equal(height, size.height);
  return { time, clockMinutes, camera, player, settings, width, height };
}
