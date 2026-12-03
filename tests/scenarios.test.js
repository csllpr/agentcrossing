import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld } from '../sim/world.js';
import { attachResidents, controllerFor, gardeningDecision } from '../residents/index.js';
import { BODY_RADIUS, createNavigation, edgeDistance } from '../sim/spatial.js';

const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
const mapId = project.maps[0].id;
function scenario(controller = controllerFor('gardening'), content = project) {
  const world = createWorld(content, mapId);
  attachResidents(world, () => controller);
  return world;
}
const bedOf = (w) => w.placements.find((p) => p.id === w.resident.targetId);
function approach(w) {
  for (let i = 0; i < 180 && !w.canTalk(); i++) {
    w.step(1 / 60, { x: w.resident.x - w.player.x, z: w.resident.z - w.player.z });
  }
  assert.ok(w.canTalk());
}
function interrupt(w) {
  approach(w);
  assert.equal(w.resident.mode, 'walking');
  assert.ok(w.talk());
  const paused = structuredClone(w.resident),
    playerAt = { ...w.player };
  w.step(6, { x: 1, z: 0 });
  assert.deepEqual(w.resident, paused);
  assert.deepEqual(w.player, playerAt);
  assert.equal(bedOf(w).wet, false);
  assert.ok(w.dismiss());
}

test('unattended gardener reaches the assigned bed and waters exactly once', () => {
  const w = scenario();
  w.step(80);
  assert.equal(w.resident.mode, 'waiting');
  assert.equal(bedOf(w).wet, true);
  const waters = w.trace.filter(
    (e) => e.kind === 'outcome' && e.action === 'water' && e.status === 'completed',
  );
  assert.equal(waters.length, 1);
  assert.equal(w.trace.filter((e) => e.reason === 'arrival').length, 1);
  assert.equal(bedOf(scenario()).wet, false);
});

test('talk pauses the walk and dismissal resumes the same target', () => {
  const w = scenario();
  interrupt(w);
  assert.equal(w.resident.mode, 'walking');
  const x = w.player.x;
  w.step(0.25, { x: -1, z: 0 });
  assert.ok(w.player.x < x);
  w.step(30);
  assert.equal(bedOf(w).wet, true);
});

test('same conversation inputs produce waiting with the alternate controller', () => {
  const w = scenario(controllerFor('wait-after-talk'));
  interrupt(w);
  const afterTalk = { ...w.resident };
  w.step(30);
  assert.equal(w.resident.mode, 'waiting');
  assert.deepEqual(w.resident, afterTalk);
  assert.equal(bedOf(w).wet, false);
});

test('out-of-range watering is rejected and reported at the next opportunity', () => {
  const observations = [];
  const w = scenario({
    decide(o) {
      observations.push(o);
      if (o.trigger === 'spawn') return { type: 'water', targetId: o.target.id };
      return { type: 'wait' };
    },
  });
  assert.equal(w.lastOutcome.status, 'rejected');
  assert.equal(bedOf(w).wet, false);
  w.step(0.1);
  assert.equal(observations[1].trigger, 'rejection');
  assert.match(observations[1].previousOutcome.reason, /outside watering range/);
  assert.equal(w.resident.mode, 'waiting');
  assert.equal(bedOf(w).wet, false);
});

test('delayed controller result cannot supersede an active conversation', async () => {
  let resolve;
  const w = scenario({
    decide(o) {
      if (o.trigger === 'spawn')
        return new Promise((r) => {
          resolve = r;
        });
      return gardeningDecision(o);
    },
  });
  approach(w);
  assert.ok(w.talk());
  resolve({ type: 'walk', targetId: w.resident.targetId });
  await Promise.resolve();
  assert.ok(w.trace.some((e) => e.kind === 'stale'));
  const paused = { ...w.resident };
  w.step(5);
  assert.equal(w.resident.mode, 'talking');
  assert.deepEqual(w.resident, paused);
  assert.equal(bedOf(w).wet, false);
});

test('resident navigates around a rotated obstacle to a relocated bed', () => {
  const edited = structuredClone(project);
  const map = edited.maps[0];
  const s = map.spawns[0];
  const bed = map.placements.find((p) => p.id === s.targetId);
  Object.assign(bed, { x: 4, z: 3.4, rotation: 30 });
  const tree = map.placements.find((p) => p.assetId === 'tree');
  Object.assign(tree, { x: 0.1, z: 1.6, rotation: 45 });
  const box = createNavigation(map, edited.assets).getBox(tree.id);
  const w = scenario(controllerFor('gardening'), edited);
  for (let i = 0; i < 60 * 30; i++) {
    w.step(1 / 60);
    assert.ok(edgeDistance(w.resident, box) >= BODY_RADIUS - 1e-6);
  }
  assert.equal(bedOf(w).wet, true);
  assert.equal(bed.wet, false);
});
