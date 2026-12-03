import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, restoreWorld } from '../sim/world.js';
import { attachResidents, controllerFor } from '../residents/index.js';

const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
const saved = (world) => JSON.parse(JSON.stringify(world.snapshot()));
const attach = (world) => {
  attachResidents(world, () => controllerFor('gardening'));
  return world;
};
const bedOf = (world) => world.placements.find((p) => p.id === world.resident.targetId);
const waters = (world) => world.trace.filter((e) => e.action === 'water' && e.status === 'completed');

test('a restored walk replans, a partial watering finishes once, and a completed bed stays wet on launch', () => {
  let world = attach(createWorld(project, 'garden-plaza'));
  world.step(0.5);
  let initial = saved(world);
  assert.equal(initial.residents[0].mode, 'walking');
  world = attach(restoreWorld(project, initial));
  assert.deepEqual([world.resident.x, world.resident.z], [initial.residents[0].x, initial.residents[0].z]);
  for (let i = 0; i < 1800 && world.resident.mode === 'walking'; i++) world.step(1 / 30);
  world.step(0.8);
  assert.equal(world.resident.mode, 'watering');
  const progress = world.resident.progress;
  const pending = saved(world);
  assert.ok(progress > 0 && progress < 0.5);
  world = attach(restoreWorld(project, pending));
  assert.equal(world.resident.progress, progress);
  assert.equal(bedOf(world).wet, false);
  world.step(2.3 * (1 - progress) - 0.05);
  assert.equal(bedOf(world).wet, false);
  world.step(0.1);
  assert.equal(bedOf(world).wet, true);
  assert.equal(waters(world).length, 1);
  world = attach(restoreWorld(project, saved(world)));
  world.step(60);
  assert.equal(bedOf(world).wet, true);
  assert.equal(waters(world).length, 0);
});

test('restore invalidates pending decisions and resumes the same open exchange', () => {
  const world = createWorld(project, 'garden-plaza');
  world.start();
  const token = world.opportunity.token;
  const restored = restoreWorld(project, saved(world));
  restored.start();
  assert.equal(restored.propose(token, { type: 'wait' }, restored.resident.id), false);
  Object.assign(restored.player, { x: restored.resident.x, z: restored.resident.z, y: restored.resident.y });
  assert.ok(restored.talk());
  const talking = attach(restoreWorld(project, saved(restored)));
  assert.equal(talking.conversationResident.id, world.resident.id);
  assert.equal(talking.resident.mode, 'talking');
  assert.ok(talking.dismiss());
  assert.equal(talking.resident.mode, 'walking');
});

test('an older snapshot defaults its calendar and a lighting scrub never awards a second day', () => {
  const old = saved(createWorld(project, 'garden-plaza'));
  old.version = 1;
  old.clock = { minutes: 1439.5, scale: 60 };
  delete old.day;
  delete old.calendarMinute;
  const world = restoreWorld(project, old);
  world.step(1);
  assert.equal(world.day, 2);
  world.clock.setTime(1439.5);
  world.step(1);
  assert.equal(world.day, 2);
  const restored = restoreWorld(project, saved(world));
  assert.equal(restored.day, world.day);
  assert.equal(restored.clock.minutes, world.clock.minutes);
});

test('reject unsupported, malformed and internally inconsistent gameplay snapshots', () => {
  const base = saved(createWorld(project, 'garden-plaza'));
  const damaged = [
    s => { delete s.calendarMinute; },
    s => { delete s.sequence; },
    s => { s.living.day++; },
    (s) => {
      s.version = 99;
    },
    (s) => {
      s.time = -2;
    },
    (s) => {
      s.clock.minutes = null;
    },
    (s) => {
      s.residents = [];
    },
    (s) => {
      s.player.x = NaN;
    },
    (s) => {
      s.conversationId = s.residents[0].id;
    },
    (s) => {
      Object.assign(s.player, { mode: 'watering', actionTarget: 'missing' });
    },
  ];
  for (const edit of damaged) {
    const snapshot = structuredClone(base);
    edit(snapshot);
    assert.throws(() => restoreWorld(project, snapshot), /snapshot/i);
  }
  assert.deepEqual(saved(restoreWorld(project, base)), base);
});

test('a pre-inventory snapshot resumes a legacy gardener’s can and remaining watering time', () => {
  const w = attach(createWorld(project, 'garden-plaza'));
  for (let i = 0; i < 1500 && w.resident.mode === 'walking'; i++) w.step(1 / 30);
  w.step(0.9);
  const legacy = saved(w);
  legacy.version = 1;
  delete legacy.day;
  delete legacy.calendarMinute;
  delete legacy.living;
  delete legacy.town;
  legacy.residents[0].activeTool = w.resident.id + '-tool';
  const migrated = attach(restoreWorld(project, legacy));
  assert.equal(migrated.resident.progress, w.resident.progress);
  assert.equal(migrated.resident.activeTool, migrated.living.equipped(migrated.resident).id);
  migrated.step(1.5);
  assert.ok(bedOf(migrated).wet);
  assert.equal(waters(migrated).length, 1);
});
