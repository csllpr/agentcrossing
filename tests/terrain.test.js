import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BODY_RADIUS, containsFeature, groundHeight, submergedGroundRects, surfaceAt, validateTerrain,
} from '../content/terrain.js';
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

test('walking stops where each ramp gets too deep, including the width of the walker', () => {
  for (const [uphill, dx, dz] of [['west', 1, 0], ['east', -1, 0], ['north', 0, 1], ['south', 0, -1]]) {
    const map = mapWith(feature('slope', 0, 0, 8, 8, { rise: -2.4, uphill }));
    const nav = createNavigation(map, []);
    const at = (d) => ({ x: d * dx, z: d * dz });
    assert.equal(surfaceAt(map, dx * 2.5, dz * 2.5).kind, 'shallows');
    assert.equal(surfaceAt(map, dx * 2.6, dz * 2.6).kind, 'deep-water');
    assert.ok(nav.clear(at(-4), at(2.5 - BODY_RADIUS - 0.01)), uphill);
    assert.equal(nav.clear(at(-4), at(2.5 - BODY_RADIUS + 0.01)), false, uphill);
    assert.equal(nav.clear(at(3), at(3)), false, uphill);
  }
});

test('a thin deep channel blocks a crossing and the route planner goes around it', () => {
  const map = mapWith(
    feature('slope', -2, 0, 4, 4, { id: 'west', rise: -1.951, uphill: 'west' }),
    feature('slope', 2, 0, 4, 4, { id: 'east', rise: -1.951, uphill: 'east' }),
  );
  map.placements = [{ id: 'bed', assetId: 'flower-bed', x: 6, z: 0, rotation: 0 }];
  const nav = createNavigation(map, assets);
  const start = { x: -5, z: 0 };
  assert.equal(nav.terrainConnected(start, { x: 5, z: 0 }), false);
  assert.equal(nav.clear(start, { x: 5, z: 0 }), false);
  const route = nav.route(start, nav.getBox('bed'));
  assert.ok(route?.some((p) => Math.abs(p.z) > 2), 'route passes around the channel end');
  for (const [i, end] of route.entries()) assert.ok(nav.clear(i ? route[i - 1] : start, end));
});

test('submerged rectangles follow the highest overlapping relief and leave channels and decks clear', () => {
  const map = mapWith(
    feature('slope', 0, 0, 8, 8, { id: 'east', rise: -2.4, uphill: 'west' }),
    feature('slope', 0, 0, 8, 8, { id: 'south', rise: -2.4, uphill: 'north' }),
    feature('height', 3, 3, 1, 1, { rise: -2.2 }),
    feature('bridge', 3.3, 3.3, 0.2, 0.2),
    feature('river', 3.8, 3, 0.2, 1.5),
  );
  const rects = submergedGroundRects(map, -0.95);
  for (let x = -4.01; x < 4.1; x += 0.09) {
    for (let z = -4.02; z < 4.1; z += 0.09) {
      const surface = surfaceAt(map, x, z);
      const covers = rects.filter((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
      assert.equal(covers.length, Number(surface.kind === 'deep-water'), [x, z].join(','));
    }
  }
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
      feature('slope', 12, 0, 3, 3, { rise: 0, uphill: 'up' }),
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

test('authored starts leave room for the whole actor at the wading limit', () => {
  const map = mapWith(feature('height', 2, 0, 4, 8, { id: 'seabed', rise: -2.2 }));
  map.player.x = 1;
  map.spawns = [{ id: 'resident', x: -0.2, z: 0 }];
  map.testStarts = [{ id: 'dry-start', x: -0.5, z: 0 }];
  const errors = [];
  validateTerrain(map, (owner, message) => errors.push({ owner, message }));
  assert.deepEqual(errors.map((e) => e.owner), ['island/player', 'island/resident']);
  assert.ok(errors.every((e) => e.message.includes('seabed')));
  const nav = createNavigation(map, []);
  for (const actor of [map.player, ...map.spawns, ...map.testStarts])
    assert.equal(nav.clear(actor, actor), actor.id === 'dry-start');
});
