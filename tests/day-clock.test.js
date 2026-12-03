import assert from 'node:assert/strict';
import test from 'node:test';
import { createDayClock, formatTime } from '../sim/day-clock.js';

test('the day clock wraps midnight, keeps fractional minutes and ignores wall-clock time', () => {
  let elapsed = 0;
  const clock = createDayClock(() => elapsed);
  assert.equal(formatTime(clock.minutes), '12:00');
  clock.setTime(1439.5);
  elapsed += 0.5;
  assert.equal(clock.minutes, 0);
  elapsed += 86400 + 0.25;
  assert.equal(clock.minutes, 0.25);
  assert.equal(formatTime(clock.minutes), '00:00');
  clock.setTime(-1);
  assert.equal(formatTime(clock.minutes), '23:59');
});

test('scrubbing, freezing and changing rate keep a continuous independent clock', () => {
  let elapsed = 0;
  const clock = createDayClock(() => elapsed);
  elapsed = 0.5;
  clock.setScale(0);
  elapsed += 90;
  assert.equal(clock.minutes, 720.5);
  clock.setTime(360);
  clock.setScale(3600);
  assert.equal(clock.minutes, 360);
  elapsed += 2;
  assert.equal(clock.minutes, 480);
  clock.setScale(1);
  elapsed += 60;
  assert.equal(clock.minutes, 481);
  assert.throws(() => clock.setScale(-1), RangeError);
  assert.throws(() => clock.setTime(NaN), RangeError);
});
