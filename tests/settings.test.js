import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings, readSettings } from '../client/settings.js';

const defaults = {
  view: 'town',
  curve: 1,
  renderScale: 1,
  shadows: true,
  planarReflections: false,
  cottageBounce: false,
  softShadows: false,
  ambientOcclusion: false,
  volumetricLighting: false,
  volume: 0.5,
  timeOfDay: 720,
  timeScale: 60,
};

test('missing or invalid Play preferences restore individual defaults', () => {
  assert.deepEqual(normalizeSettings(null), defaults);
  assert.deepEqual(
    normalizeSettings({
      view: 'walking', curve: '1', renderScale: 7, shadows: 'yes', planarReflections: 'true', volume: null,
      cottageBounce: 1, softShadows: 'yes', ambientOcclusion: 'true', volumetricLighting: [],
    }),
    defaults,
  );
});

test('valid zero and false preferences survive and numeric controls stay in range', () => {
  const flatMuted = {
    ...defaults,
    view: 'first-person',
    curve: 0,
    renderScale: 0.75,
    shadows: false,
    planarReflections: true,
    cottageBounce: true,
    softShadows: true,
    ambientOcclusion: true,
    volumetricLighting: true,
    volume: 0,
  };
  assert.deepEqual(normalizeSettings(flatMuted), flatMuted);
  assert.equal(normalizeSettings({ curve: 100, volume: -1 }).curve, 2);
  assert.equal(normalizeSettings({ volume: -1 }).volume, 0);
  assert.equal(normalizeSettings({ volume: Infinity }).volume, defaults.volume);
});

test('legacy preferences acquire the day clock, and zero represents frozen midnight', () => {
  const legacy = { view: 'first-person', volume: 0 };
  assert.deepEqual(normalizeSettings(legacy), { ...defaults, ...legacy });
  assert.deepEqual(normalizeSettings({ timeOfDay: 0, timeScale: 0 }), {
    ...defaults,
    timeOfDay: 0,
    timeScale: 0,
  });
  assert.equal(normalizeSettings({ timeOfDay: 1700 }).timeOfDay, 1439);
  assert.equal(normalizeSettings({ timeOfDay: 45.8 }).timeOfDay, 46);
  assert.equal(normalizeSettings({ timeOfDay: '06:00', timeScale: -1 }).timeOfDay, 720);
  assert.equal(normalizeSettings({ timeScale: 2 }).timeScale, 60);
  for (const timeScale of [1, 60, 600, 3600])
    assert.equal(normalizeSettings({ timeScale }).timeScale, timeScale);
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
