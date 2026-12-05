import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateProject } from '../content/index.js';
import { MAX_WADING_DEPTH, surfaceAt } from '../content/terrain.js';
import { plazaPaths } from '../content/plaza-paths.js';
import { createNavigation } from '../sim/spatial.js';
import { createWorld, restoreWorld } from '../sim/world.js';
import { attachResidents, controllerFor, gardeningDecision } from '../residents/index.js';

function pair({ sharedBed = false } = {}) {
  const placements = sharedBed
    ? [{ id: 'bed-a', x: 2, z: 0 }]
    : [
        { id: 'bed-a', x: 4, z: 4 },
        { id: 'bed-b', x: 8, z: 0 },
      ];
  const map = {
    id: 'neighborhood',
    width: 24,
    depth: 18,
    placements: placements.map((p) => ({ ...p, assetId: 'flower-bed', rotation: 0, wet: false })),
    spawns: [
      { id: 'a', x: 0.25, z: sharedBed ? 0 : 3.5, targetId: 'bed-a' },
      { id: 'b', x: sharedBed ? 3.75 : 0.5, z: 0, targetId: sharedBed ? 'bed-a' : 'bed-b' },
    ].map((s) => ({ ...s, characterId: s.id, rotation: 90, toolAssetId: 'watering-can' })),
    player: { x: 0, z: 1, rotation: 0 },
  };
  return createWorld({ maps: [map], assets: [{ id: 'flower-bed', footprint: [2.6, 1.6] }] }, map.id);
}

test('talking to the nearest resident pauses only their activity', () => {
  const w = pair();
  attachResidents(w, () => controllerFor('gardening'));
  const [a, b] = w.residents;
  assert.equal(w.resident, a);
  assert.equal(w.talkCandidate(), b);
  assert.equal(w.canTalk(a.id), false);
  assert.ok(w.talk());
  assert.equal(w.conversationResident, b);
  assert.equal(w.talk(a.id), false);
  const stopped = { ...b };
  w.step(20);
  assert.equal(a.mode, 'waiting');
  assert.deepEqual(b, stopped);
  assert.deepEqual(
    w.placements.map((p) => p.wet),
    [true, false],
  );
  assert.ok(w.dismiss());
  assert.equal(w.conversationResident, null);
  w.step(20);
  assert.deepEqual(
    w.placements.map((p) => p.wet),
    [true, true],
  );
});

test('delayed proposals are bound to the issuing resident and opportunity', async () => {
  const w = pair();
  const pending = new Map();
  attachResidents(w, (r) => ({
    decide(view) {
      if (view.trigger === 'spawn') return new Promise((resolve) => pending.set(r.id, resolve));
      return gardeningDecision(view);
    },
  }));
  assert.ok(w.talk('b'));
  pending.get('b')({ type: 'walk', targetId: 'bed-b' });
  pending.get('a')({ type: 'walk', targetId: 'bed-a' });
  await Promise.resolve();
  assert.equal(w.residents[0].mode, 'walking');
  assert.equal(w.residents[1].mode, 'talking');
  assert.deepEqual(
    w.trace.filter((e) => e.kind === 'stale').map((e) => e.residentId),
    ['b'],
  );
});

test('two residents at the same dry bed produce one completed watering', () => {
  const w = pair({ sharedBed: true });
  attachResidents(w, () => controllerFor('gardening'));
  w.step(10);
  const outcomes = w.trace.filter((e) => e.kind === 'outcome');
  assert.ok(
    outcomes.some(
      (e) => e.residentId === 'b' && e.status === 'rejected' && e.reason.includes('Another resident'),
    ),
  );
  assert.deepEqual(
    outcomes.filter((e) => e.action === 'water' && e.status === 'completed').map((e) => e.residentId),
    ['a'],
  );
  assert.equal(w.placements[0].wet, true);
});

function alderBay() {
  const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
  const map = project.maps.find((m) => m.id === 'alder-bay');
  assert.ok(map, 'Alder Bay must be present in the saved project');
  return { project, map };
}

test('Cockle Beach lets the player wade, resume in the shallows and walk back to dry sand', () => {
  const { project, map } = alderBay();
  let world = createWorld(project, map.id, 'cockle-beach');
  const sea = map.terrain.seaLevel;
  assert.ok(world.player.y > sea);
  world.step(4, { x: -1, z: 0 });
  const { x, y, z } = world.player;
  assert.equal(surfaceAt(map, x, z).kind, 'shallows');
  assert.ok(sea - y > 0.39 && sea - y <= MAX_WADING_DEPTH);
  assert.equal(surfaceAt(map, x - 0.5, z).kind, 'deep-water');
  assert.equal(world.living.account(world.player).swimming, false);
  world = restoreWorld(project, world.snapshot());
  assert.deepEqual([world.player.x, world.player.y, world.player.z], [x, y, z]);
  world.step(1, { x: -1, z: 0 });
  assert.equal(world.player.x, x);
  world.step(3, { x: 1, z: 0 });
  assert.ok(world.player.y > sea);
  assert.equal(surfaceAt(map, world.player.x, world.player.z).kind, 'slope');
});

test('the Cockle foreshore grades continuously from the meadow and both headlands into the harbour', () => {
  const { map } = alderBay();
  const sections = [
    ...[36, 39, 42].map((z) => [[47, z], [16.25, z]]),
    ...[19, 27].flatMap((x) => [[[x, 31], [x, 39]], [[x, 47], [x, 39]]]),
  ];
  for (const [[x, z], [endX, endZ]] of sections) {
    let last = surfaceAt(map, x, z);
    assert.equal(last.height, map.terrain.baseHeight);
    const length = Math.hypot(endX - x, endZ - z);
    const steps = Math.ceil(length / 0.25);
    const kinds = new Set();
    for (let i = 1; i <= steps; i++) {
      const next = surfaceAt(map, x + (endX - x) * i / steps, z + (endZ - z) * i / steps);
      const drop = last.height - next.height;
      assert.ok(drop >= -1e-8 && drop <= 0.5 * length / steps, `Unexpected grade from (${x}, ${z}) to (${endX}, ${endZ})`);
      kinds.add(next.kind);
      last = next;
    }
    assert.ok(kinds.has('shallows'));
    assert.equal(last.kind, 'deep-water');
  }
  assert.equal(surfaceAt(map, 15.75, 39).kind, 'river');
});

// Sample on whole-metre grid intersections. Every accepted edge is an actual
// player-sized segment checked against the simulation's elevation and obstacles.
function reachableGround(nav, start) {
  const tiles = new Set(),
    queue = [];
  const key = (x, z) => x + ',' + z;
  function enqueue(from, x, z) {
    const k = key(x, z),
      to = { x, z };
    if (tiles.has(k) || !nav.clear(from, to)) return;
    tiles.add(k);
    queue.push(to);
  }
  for (const x of [Math.floor(start.x), Math.ceil(start.x)])
    for (const z of [Math.floor(start.z), Math.ceil(start.z)]) enqueue(start, x, z);
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    enqueue(p, p.x - 1, p.z);
    enqueue(p, p.x + 1, p.z);
    enqueue(p, p.x, p.z - 1);
    enqueue(p, p.x, p.z + 1);
  }
  return (p) => {
    for (const x of [Math.floor(p.x), Math.ceil(p.x)])
      for (const z of [Math.floor(p.z), Math.ceil(p.z)])
        if (tiles.has(key(x, z)) && nav.clear({ x, z }, p)) return true;
    return false;
  };
}

test('Alder Bay test starts, bridges and inclines connect to the arrival on foot', () => {
  const { project, map } = alderBay();
  assert.deepEqual([map.width, map.depth], [112, 96]);
  const nav = createNavigation(map, project.assets);
  const reachable = reachableGround(nav, map.player);
  for (const start of map.testStarts) {
    assert.ok(reachable(start), start.name + ' must be reachable on foot');
    const world = createWorld(project, map.id, start.id);
    assert.deepEqual(
      [world.player.x, world.player.z, world.player.rotation],
      [start.x, start.z, start.rotation],
    );
  }
  for (const entrance of plazaPaths(map, project.assets).filter((path) => !path.id)) {
    const [x, z] = entrance.points[0];
    assert.ok(reachable({ x, z }), 'Cottage front steps must connect to the town');
  }
  let crossings = 0;
  for (const f of map.terrain.features) {
    if (f.kind !== 'bridge' && f.kind !== 'slope') continue;
    assert.ok(reachable(f), f.name + ' must connect to the walking network');
    const alongX = f.kind === 'bridge' ? f.width >= f.depth : ['east', 'west'].includes(f.uphill);
    const axis = alongX ? 'x' : 'z',
      half = (alongX ? f.width : f.depth) / 2;
    let banks = 0;
    const ends = [-1, 1].map((side) => {
      const p = { x: f.x, z: f.z };
      p[axis] += side * (half + 0.4);
      const beyond = surfaceAt(map, p.x, p.z).kind;
      if (f.kind === 'slope' && beyond === 'deep-water') {
        // A foreshore continues offshore past the walking limit. Its dry
        // approach must still reach the middle of the ramp.
        p[axis] = f[axis];
      } else if (f.kind === 'bridge' && (beyond === 'ocean' || beyond === 'river')) {
        // A harbour pier can end over open water. Reach its outer planks
        // while leaving the walking body's normal clearance at the tip.
        p[axis] = f[axis] + side * (half - 0.4);
      } else banks++;
      return p;
    });
    assert.ok(
      banks >= 1 && nav.clear(...ends),
      f.name + ' must have a clear approach and traversable length',
    );
    if (f.kind === 'bridge' && banks === 2) crossings++;
  }
  assert.ok(crossings >= 3, 'Multiple bank-to-bank crossings keep the districts connected');
});

test('each town gardener reaches and waters their assigned bed exactly once', () => {
  const { project, map } = alderBay();
  const w = createWorld(project, map.id);
  assert.ok(w.residents.length > 1, 'The town needs multiple residents for this scenario');
  attachResidents(w, () => controllerFor('gardening'));
  w.step(4 * 60);
  for (const r of w.residents) {
    const bed = w.placements.find((p) => p.id === r.targetId);
    assert.equal(bed.wet, true, r.id + ' must water ' + r.targetId);
    const completed = w.trace.filter(
      (e) =>
        e.kind === 'outcome' && e.status === 'completed' && e.action === 'water' && e.residentId === r.id,
    );
    assert.equal(completed.length, 1, r.id);
  }
  assert.ok(
    map.placements.filter((p) => p.assetId === 'flower-bed').every((p) => !p.wet),
    'Authored flower beds stay dry',
  );
});

test('saved test starts and launch agree on prop, riverbank and bridge clearance', () => {
  const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
  const map = project.maps.find((m) => m.id === 'garden-plaza');
  const start = { id: 'arrival', name: 'Arrival', x: 1, z: 0, rotation: 0 };
  map.testStarts = [start];
  map.player = { ...map.player, x: -8, z: 5 };
  map.spawns = [];
  map.placements = [{ id: 'turn', assetId: 'house', x: -4, z: 0, rotation: 90 }];
  const river = { id: 'river', name: 'River', kind: 'river', x: 1, z: 0, width: 2, depth: 16 };
  const deck = { id: 'deck', name: 'Deck', kind: 'bridge', x: 1, z: 0, width: 4, depth: 0.6 };
  map.terrain = { baseHeight: 1, seaLevel: 0, features: [river, deck] };
  for (const [point, message] of [
    [{ x: 1, z: 0 }, 'river'],
    [{ x: -0.15, z: 3 }, 'river'],
    [{ x: -4, z: 2.6 }, 'turn'],
  ]) {
    Object.assign(start, point);
    const diagnostics = validateProject(project);
    assert.ok(
      diagnostics.some((d) => d.owner === map.id + '/arrival' && d.message.includes(message)),
      message,
    );
    assert.throws(() => createWorld(project, map.id, start.id), /blocked/);
  }
  deck.depth = 2;
  Object.assign(start, { x: 1, z: 0 });
  assert.deepEqual(
    validateProject(project).filter((d) => d.owner === map.id + '/arrival'),
    [],
  );
  assert.equal(createWorld(project, map.id, start.id).player.x, start.x);
});
