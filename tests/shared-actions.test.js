import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, restoreWorld } from '../sim/world.js';
import { attachResidents, controllerFor } from '../residents/index.js';

const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
const waiter = () => ({ decide: () => ({ type: 'wait' }) });
function garden() {
  const world = createWorld(project, 'garden-plaza');
  const bed = world.placements.find((p) => p.id === world.resident.targetId);
  const route = world
    .navigation(world.player)
    .route(world.player, world.navigation(world.player).getBox(bed.id));
  const end = route.at(-1);
  const station = { ...end, y: world.navigation(world.player).heightAt(end) };
  Object.assign(world.player, station);
  Object.assign(world.resident, station);
  return { world, bed };
}
function equipCan(w, actor) {
  const item = w.living.account(actor).pockets.find((i) => i.definitionId === 'watering-can');
  if (w.living.equipped(actor)?.id === item.id) return;
  const option = w.actions(actor.id).find((a) => a.type === 'equip' && a.instanceId === item.id);
  assert.ok(w.request(actor.id, option).ok);
}

test('a player and controller reach and water two copies of the same dry bed with the same wear and state', () => {
  const states = [];
  for (const useResident of [false, true]) {
    const { world, bed } = garden();
    const person = useResident ? world.resident : world.player;
    equipCan(world, person);
    const before = world.living.equipped(person).durability;
    if (useResident) attachResidents(world, () => controllerFor('gardening'));
    else {
      attachResidents(world, waiter);
      const option = world.actions(person.id).find((a) => a.type === 'water' && a.targetId === bed.id);
      assert.ok(world.request(person.id, option).ok);
    }
    world.step(0.8);
    const reloaded = restoreWorld(project, world.snapshot());
    attachResidents(reloaded, waiter);
    reloaded.step(1.6);
    states.push(reloaded.placements.find((p) => p.id === bed.id));
    assert.equal(reloaded.living.equipped(reloaded.actor(person.id)).durability, before - 1);
  }
  assert.deepEqual(states[0], states[1]);
  assert.ok(states[0].wet);
});

test('both actors reject identical missing, broken, foreign and out-of-reach watering requests', () => {
  for (const cause of ['missing', 'broken', 'foreign', 'distant']) {
    const { world, bed } = garden();
    const reasons = [];
    const action = { type: 'water', targetId: bed.id };
    for (const actor of [world.player, world.resident]) {
      equipCan(world, actor);
      if (cause === 'distant') actor.z -= 5;
      if (cause === 'broken') world.living.equipped(actor).durability = 0;
      if (cause === 'missing')
        world.request(
          actor.id,
          world.actions(actor.id).find((a) => a.type === 'stow'),
        );
      if (cause === 'foreign') action.itemId = 'other-tool';
    }
    const playerResult = world.request('player', action);
    assert.equal(playerResult.ok, false);
    reasons.push(playerResult.reason);
    attachResidents(world, () => ({ decide: () => action }));
    assert.equal(world.resident.lastOutcome.status, 'rejected');
    reasons.push(world.resident.lastOutcome.reason);
    assert.equal(reasons[0], reasons[1]);
    assert.equal(bed.wet, false);
  }
});

test('one actor holds the bed claim; an interrupted watering releases it without wearing the can', () => {
  const { world, bed } = garden();
  equipCan(world, world.player);
  const can = world.living.equipped(world.player);
  const action = { type: 'water', targetId: bed.id };
  assert.ok(world.request('player', action).ok);
  attachResidents(world, () => ({
    decide: (view) => (view.trigger === 'spawn' ? action : { type: 'wait' }),
  }));
  assert.match(world.resident.lastOutcome.reason, /Another resident or player/);
  const durability = can.durability;
  world.step(0.8);
  assert.ok(world.talk());
  assert.equal(can.durability, durability);
  assert.equal(bed.wet, false);
  assert.ok(world.dismiss());
  assert.ok(world.request(world.resident.id, action).ok);
  world.step(3);
  assert.equal(bed.wet, true);
  assert.equal(world.trace.filter((e) => e.status === 'completed' && e.action === 'water').length, 1);
});

test('playing into a new day dries the bed and a waiting gardener takes a fresh opportunity', () => {
  const { world, bed } = garden();
  bed.wet = true;
  world.clock.setTime(1439.5);
  attachResidents(world, () => controllerFor('gardening'));
  assert.equal(world.resident.mode, 'waiting');
  world.step(0.6);
  assert.equal(world.day, 2);
  assert.equal(bed.wet, false);
  world.step(3);
  assert.equal(bed.wet, true);
  const offer = world.living.state.favours.find(
    (f) => f.requester === world.resident.id && f.courier === world.player.id,
  );
  assert.ok(offer);
});

test('a resident initiates an authored exchange; the saved speaker, turn and recipient resume together', () => {
  const story = structuredClone(project);
  const map = story.maps.find((m) => m.id === 'garden-plaza');
  const spawn = map.spawns[0];
  Object.assign(spawn, { x: map.player.x, z: map.player.z });
  const character = story.characters.find((c) => c.id === spawn.characterId);
  character.dialogue = ['Good morning.', 'There are apples by the road.', 'See you tomorrow.'];
  const w = createWorld(story, map.id);
  attachResidents(w, () => ({
    decide: (o) => (o.trigger === 'spawn' ? { type: 'talk', targetId: 'player' } : { type: 'listen' }),
  }));
  assert.equal(w.dialogue.initiatorId, spawn.id);
  assert.equal(w.dialogue.text, character.dialogue[0]);
  assert.ok(w.advanceDialogue());
  const restored = restoreWorld(story, w.snapshot());
  attachResidents(restored, () => controllerFor('gardening'));
  assert.equal(restored.dialogue.index, 1);
  assert.equal(restored.dialogue.speakerId, spawn.id);
  assert.equal(restored.dialogue.text, character.dialogue[1]);
  assert.ok(restored.advanceDialogue());
  assert.equal(restored.dialogue.text, character.dialogue[2]);
  assert.ok(restored.advanceDialogue());
  assert.equal(restored.conversationResident, null);
});

test('walking to a remembered fixture turns to face it upon arrival', () => {
  const w = createWorld(project, 'alder-bay');
  const target = w.living.targets(w.player).find((t) => t.kind === 'workshop');
  assert.ok(w.request('player', { type: 'walk', targetId: target.id }).ok);
  w.step(15);
  const dx = target.x - w.player.x,
    dz = target.z - w.player.z;
  assert.equal(w.player.mode, 'idle');
  assert.ok(Math.abs(w.player.rotation - (Math.atan2(dx, dz) * 180) / Math.PI) < 1e-6);
});
