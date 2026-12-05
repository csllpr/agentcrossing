import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

// A legal walk to Garden Plaza's cottage followed by the same few steps onto its rug.
export async function stageCottageLight(page, url, { view = 'town', minute = 720, settings = {} } = {}) {
  await page.addInitScript((prefs) => {
    localStorage.setItem('agent-crossing.play-settings.v1', JSON.stringify(prefs));
  }, { ...settings, view, timeScale: 0, timeOfDay: minute });
  await page.clock.install({ time: new Date('2026-12-05T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-12-05T00:01:00Z'));
  await page.goto(new URL('/play?map=garden-plaza', url).href);
  const deadline = performance.now() + 15000;
  while (!await page.evaluate(() => !!window.__playStats)) {
    assert.ok(performance.now() < deadline, 'Garden Plaza did not mount');
    await delay(30);
  }
  const click = (locator) => locator.evaluate((element) => element.click());
  const button = (name) => page.getByRole('button', { name, exact: true });
  const tick = () => page.clock.fastForward(125);
  const snap = () => page.evaluate(() => window.__playStats.snapshot());
  await tick();
  await click(button('Places'));
  await click(page.locator('[data-destination="town/door/house-01"]'));
  for (let i = 0; (await snap()).playerMode === 'walking'; i++) {
    assert.ok(i < 300, 'Cottage door was unreachable');
    await tick();
  }
  await click(button('Interact'));
  await click(page.locator('[data-verb="enter"]').first());
  await tick();
  assert.equal((await snap()).location, 'room:house-01');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 4; i++) await tick();
  await page.keyboard.up('KeyW');
  // Let the follow camera settle after the move from town coordinates.
  for (let i = 0; i < 12; i++) await tick();
  const pose = await snap();
  assert.equal(pose.clockMinutes, minute);
  return pose;
}
