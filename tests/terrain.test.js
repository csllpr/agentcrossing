import test from 'node:test';
import assert from 'node:assert/strict';
import { containsFeature, groundHeight, surfaceAt, validateTerrain } from '../content/terrain.js';
import { createNavigation } from '../sim/spatial.js';
import { createWorld } from '../sim/world.js';
import { attachResidents, controllerFor } from '../residents/index.js';

const feature = (kind, x, z, width, depth, fields = {}) => ({
  id: kind,
  name: kind,
  kind,
  x,
  z,
  width,
  depth,
  ...fields,
});
const mapWith = (...features) => ({
  id: 'island',
  width: 24,
  depth: 16,
  placements: [],
  spawns: [],
  player: { x: -3, z: 0, rotation: 90 },
  terrain: { baseHeight: 1, seaLevel: -0.5, features },
});
const river = feature('river', 0, 0, 1.5, 16);
const bridge = feature('bridge', 0, 3, 3, 1.6);
const terrace = feature('height', 0, -4, 8, 4, { rise: 2 });
const slope = feature('slope', 2, 0, 2, 4, { rise: 2, uphill: 'north' });
const assets = [{ id: 'flower-bed', footprint: [1, 1] }];

function scenario(map, spawn, target) {
  map.placements = [{ id: 'flowers', assetId: 'flower-bed', rotation: 0, wet: false, ...target }];
  map.spawns = [
    {
      id: 'gardener',
      characterId: 'robin',
      rotation: 0,
      targetId: 'flowers',
      toolAssetId: 'watering-can',
      ...spawn,
    },
  ];
  return createWorld({ maps: [map], assets }, map.id);
}

test('ocean surrounds each island shore; bridges span rivers; roads inherit ground elevation', () => {
  const road = feature('road', 0, 0, 16, 2);
  const map = mapWith(terrace, slope, river, road, bridge);
  for (const [x, z] of [
    [-13, 0],
    [13, 0],
    [0, 9],
    [0, -9],
  ]) {
    const sea = surfaceAt(map, x, z);
    assert.equal(sea.kind, 'ocean');
    assert.equal(sea.height, -0.5);
  }
  assert.equal(surfaceAt(map, 0, 0).kind, 'river');
  assert.equal(surfaceAt(map, 0, 3).height, 1);
  assert.equal(surfaceAt(map, 0, 3).kind, 'bridge');
  assert.deepEqual(surfaceAt(map, 2, 0), { kind: 'road', featureId: 'road', height: 2 });
  assert.equal(groundHeight(map, 0, -4), 3);
  assert.equal(surfaceAt(map, 0, -4).height, -0.5);
  assert.ok(containsFeature(bridge, 1.5, 3));
});

test('all four uphill directions rise from base to the authored height', () => {
  for (const [uphill, dx, dz] of [
    ['east', 2, 0],
    ['west', -2, 0],
    ['south', 0, 3],
    ['north', 0, -3],
  ]) {
    const map = mapWith(feature('slope', 1, 2, 4, 6, { rise: 1.5, uphill }));
    assert.equal(groundHeight(map, 1 - dx, 2 - dz), 1);
    assert.equal(groundHeight(map, 1, 2), 1.75);
    assert.equal(groundHeight(map, 1 + dx, 2 + dz), 2.5);
  }
});

test('a resident takes the bridge detour to the garden across a river', () => {
  const map = mapWith(river, bridge);
  const world = scenario(map, { x: -4, z: -2 }, { x: 4, z: -2 });
  attachResidents(world, () => controllerFor('gardening'));
  let crossedOnDeck = false;
  for (let i = 0; i < 900; i++) {
    world.step(1 / 30);
    const { x, z, y } = world.resident;
    const surface = surfaceAt(map, x, z);
    assert.notEqual(surface.kind, 'river');
    assert.equal(y, 1);
    if (Math.abs(x) < 0.74) {
      crossedOnDeck = true;
      assert.equal(surface.kind, 'bridge');
    }
  }
  assert.equal(crossedOnDeck, true);
  assert.equal(world.placements[0].wet, true);

  const without = scenario(mapWith(river), { x: -4, z: -2 }, { x: 4, z: -2 });
  attachResidents(without, () => controllerFor('gardening'));
  without.step(30);
  assert.equal(without.placements[0].wet, false);
});

test('water is impassable between banks; a bridge permits a continuous cardinal walk', () => {
  const map = mapWith(river, bridge);
  const nav = createNavigation(map, []);
  assert.equal(nav.clear({ x: -4, z: 1 }, { x: 4, z: 1 }), false);
  assert.equal(nav.clear({ x: -10, z: 3 }, { x: 10, z: 3 }), true);
  assert.equal(nav.clear({ x: 10, z: 0 }, { x: 13, z: 0 }), false);
  // A centreline too close to a bridge edge would overlap the water.
  assert.equal(nav.clear({ x: -4, z: 3.7 }, { x: 4, z: 3.7 }), false);
  const narrow = createNavigation(mapWith(feature('river', 0, 0, 0.01, 16)), []);
  assert.equal(narrow.clear({ x: -1, z: 0 }, { x: 1, z: 0 }), false);
});

test('a terrace is reachable through its slope, including resident navigation and actor elevation', () => {
  const map = mapWith(terrace, slope);
  const nav = createNavigation(map, []);
  assert.equal(nav.clear({ x: 0, z: 0 }, { x: 0, z: -4 }), false);
  assert.equal(nav.clear({ x: 0, z: 0 }, { x: 0, z: -7 }), false); // Both endpoints at the same height.
  assert.equal(nav.clear({ x: 2, z: 3 }, { x: 2, z: -4 }), true);
  const world = scenario(map, { x: -2, z: 0 }, { x: -2, z: -4 });
  attachResidents(world, () => controllerFor('gardening'));
  let halfway = false;
  let previousY = world.resident.y;
  for (let i = 0; i < 1000; i++) {
    world.step(1 / 30);
    const { y } = world.resident;
    assert.ok(Math.abs(y - previousY) < 0.03, 'Terrain should lift the walker continuously');
    if (y > 1.25 && y < 2.75) halfway = true;
    previousY = y;
  }
  assert.equal(halfway, true);
  assert.equal(world.resident.y, 3);
  assert.equal(world.placements[0].wet, true);
  const steep = createNavigation(mapWith(feature('slope', 0, 0, 4, 1, { rise: 3, uphill: 'north' })), []);
  assert.equal(steep.clear({ x: 0, z: 0 }, { x: 0, z: -0.4 }), false);
});

test('cliffs separate nearby interaction targets', () => {
  const map = mapWith(feature('height', 3, 0, 6, 8, { rise: 1 }));
  map.player = { x: 0.9, z: 0, rotation: 0 };
  const world = scenario(map, { x: -0.1, z: 0 }, { x: 0.8, z: 0 });
  assert.equal(world.canTalk(), false);
  assert.equal(world.targetDistance(), Infinity);
});

test('legacy maps keep level ground and malformed terrain is diagnosed by owner', () => {
  const map = mapWith();
  delete map.terrain;
  assert.equal(groundHeight(map, 2, 1), 0);
  assert.equal(surfaceAt(map, 20, 0).kind, 'land');
  const errors = [];
  const report = (owner, message) => errors.push({ owner, message });
  validateTerrain(map, report);
  assert.deepEqual(errors, []);
  map.terrain = {
    baseHeight: 0,
    seaLevel: 1,
    features: [
      feature('slope', 12, 0, 3, 3, { rise: -1, uphill: 'up' }),
      feature('unknown', 0, 0, 2, 2),
      null,
    ],
  };
  validateTerrain(map, report, new Set(['slope']));
  assert.ok(errors.some((e) => e.owner === 'island' && e.message.includes('ocean')));
  assert.ok(errors.some((e) => e.owner === 'island/slope' && e.message.includes('beyond')));
  assert.ok(errors.some((e) => e.owner === 'island/slope' && e.message.includes('Duplicate')));
  assert.ok(errors.some((e) => e.owner === 'island/slope' && e.message.includes('Rise')));
  assert.ok(errors.some((e) => e.owner === 'island/slope' && e.message.includes('uphill')));
  assert.ok(errors.some((e) => e.owner === 'island/unknown'));
});

test('actor starts in a river identify the actor and water feature, while starts on its bridge are valid', () => {
  const map = mapWith(river, bridge);
  map.player.x = 0;
  map.spawns = [{ id: 'robin', x: 0, z: -1 }];
  const problems = [];
  validateTerrain(map, (owner, message) => problems.push({ owner, message }));
  for (const actor of ['player', 'robin'])
    assert.ok(problems.some((p) => p.owner === 'island/' + actor && p.message.includes('river')));
  map.player.z = 3;
  map.spawns[0].z = 3;
  validateTerrain(map, (_, message) => assert.fail(message));
});
