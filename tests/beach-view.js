import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { profileSize } from './profile-size.js';

export async function wadeAtCockleBeach(page, url, view, minute, size = profileSize()) {
  await page.addInitScript(({ view, minute }) => {
    localStorage.setItem('agent-crossing.play-settings.v1', JSON.stringify({ view, timeScale: 0, timeOfDay: minute }));
  }, { view, minute });
  // Freeze before boot. Advancing the same number of browser frames fixes waves and actor poses.
  await page.clock.install({ time: new Date('2026-12-05T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-05T00:01:00Z'));
  await page.goto(url.href);
  // Poll on Node time so the game's virtual clock can stay stopped while assets load.
  const deadline = performance.now() + 15000;
  while (!await page.evaluate(() => !!window.__playStats)) {
    assert.ok(performance.now() < deadline, 'Play did not start at Cockle Beach');
    await delay(50);
  }
  // Play caps a long animation interval at 100 ms and advances the sim in 1/60 s steps.
  // One RAF per 125 ms jump gives an exact six ticks, independent of page load / vsync phase.
  const advance = async (count) => {
    for (let frame = 0; frame < count; frame++) await page.clock.fastForward(125);
  };
  await advance(3);
  // From the saved dry-sand start, wade west in both lenses. Stop on the same shelf.
  const west = view === 'town' ? 'KeyA' : 'KeyW';
  await page.keyboard.down(west);
  await advance(14);
  await page.keyboard.up(west);
  await advance(3);
  const { time, camera, player, clockMinutes, settings, width, height } =
    await page.evaluate(() => window.__playStats.snapshot());
  assert.ok(Math.abs(time - 2) < 1e-6);
  assert.equal(player.terrain, 'shallows');
  assert.equal(clockMinutes, minute);
  assert.equal(camera.type, view === 'town' ? 'OrthographicCamera' : 'PerspectiveCamera');
  assert.equal(width, size.width);
  assert.equal(height, size.height);
  return { time, clockMinutes, camera, player, settings, width, height };
}
