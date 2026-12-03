import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings, readSettings } from '../client/settings.js';

const defaults = { view: 'town', curve: 1, renderScale: 1, shadows: true, volume: 0.5 };

test('missing or invalid Play preferences restore individual defaults', () => {
  assert.deepEqual(normalizeSettings(null), defaults);
  assert.deepEqual(
    normalizeSettings({ view: 'walking', curve: '1', renderScale: 7, shadows: 'yes', volume: null }),
    defaults,
  );
});

test('valid zero and false preferences survive and numeric controls stay in range', () => {
  const flatMuted = { view: 'first-person', curve: 0, renderScale: 0.75, shadows: false, volume: 0 };
  assert.deepEqual(normalizeSettings(flatMuted), flatMuted);
  assert.equal(normalizeSettings({ curve: 100, volume: -1 }).curve, 2);
  assert.equal(normalizeSettings({ volume: -1 }).volume, 0);
  assert.equal(normalizeSettings({ volume: Infinity }).volume, defaults.volume);
});

test('corrupt stored preferences or unavailable storage leave Play usable', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: () => '{lost' },
    });
    assert.deepEqual(readSettings(), defaults);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('unavailable');
      },
    });
    const a = readSettings();
    a.volume = 0;
    assert.deepEqual(readSettings(), defaults);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  }
});
