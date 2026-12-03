import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld } from '../sim/world.js';
import { attachResidents } from '../residents/index.js';
import { createLiving } from '../sim/living.js';
import { createTown } from '../sim/town.js';
import { surfaceAt } from '../content/terrain.js';

const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));

// Follow real routes to interaction range. On each controller invitation the
// resident receives one decision opportunity and submits its own proposal.
function game(mapId, snapshot) {
  const w = createWorld(project, mapId);
  w.living ??= createLiving(w, project);
  w.town ??= createTown(w, project);
  w.refreshNavigation();
  if (snapshot) w.restore(structuredClone(snapshot));
  attachResidents(w, () => ({ decide: (view) => view.invitation || { type: 'wait' } }));
  return w;
}
function perform(w, a, type, targetId, fields = {}) {
  const action = w
    .actions(a.id)
    .find(
      (v) =>
        v.type === type &&
        v.targetId === targetId &&
        Object.entries(fields).every(([k, val]) => v[k] === val),
    );
  assert.ok(action, 'Expected ' + type + ' at ' + targetId + ' for ' + a.id);
  if (a !== w.player) {
    // The invitation is issued by the nearby player while both are at the fixture.
    Object.assign(w.player, { location: a.location, x: a.x, z: a.z, y: a.y });
    const result = w.inviteAction(a.id, action);
    assert.ok(result.ok, result.reason);
    assert.equal(a.lastOutcome?.action, type);
  } else {
    const r = w.request(a.id, action);
    assert.ok(r.ok, r.reason);
  }
}
function reach(w, a, id) {
  const result = w.approach(a, id);
  assert.ok(result.ok, id + ': ' + result.reason);
  for (let i = 0; i < 600 && a.mode === 'walking'; i++) w.step(0.5);
  assert.notEqual(a.mode, 'walking', 'Travel to ' + id);
}
for (const mapId of ['garden-plaza', 'alder-bay']) {
  test(mapId + ' • build a bridge, visit Shell Cay and restore a settled household', () => {
    const w = game(mapId),
      a = w.player,
      r = w.resident;
    const target = (id) => 'town/' + id;
    const go = (actor, id) => reach(w, actor, target(id));
    const use = (actor, type, id, fields) => perform(w, actor, type, target(id), fields);
    go(a, 'council');
    use(a, 'permit', 'council');
    use(a, 'accept-goal', 'council');
    use(a, 'welcome-kit', 'council');
    go(a, 'bank/-1');
    const opposite = w.town.targets(a).find((f) => f.id === target('bank/1'));
    const near = w.town.targets(a).find((f) => f.id === target('bank/-1'));
    assert.equal(w.navigation(a).clear(near, opposite), false);
    use(a, 'propose', 'bank/-1');
    go(r, 'bank/-1');
    use(r, 'fund', 'bank/-1');
    use(a, 'fund', 'bank/-1');
    assert.equal(w.request(r.id, { type: 'build', targetId: near.id }).ok, false);
    use(a, 'build', 'bank/-1');
    assert.equal(w.navigation(a).clear(near, opposite), true);
    go(a, 'ferry');
    use(a, 'depart', 'ferry');
    go(a, 'shells');
    use(a, 'beachcomb', 'shells');
    go(a, 'camp');
    use(a, 'invite-visitor', 'camp');
    go(a, 'return');
    use(a, 'arrive', 'return');
    go(a, 'council');
    use(a, 'host', 'council');
    use(a, 'complete-goal', 'council');
    use(a, 'claim-reward', 'council');
    use(a, 'participate', 'council');
    const cottage = w.town.targets(a).find((f) => f.kind === 'door');
    reach(w, a, cottage.id);
    perform(w, a, 'recruit', cottage.id);
    const rowan = w.actor('rowan-visitor');
    assert.equal(rowan.location, 'room:' + cottage.house);
    const saved = w.snapshot(),
      next = game(mapId, saved);
    assert.equal(next.town.state.works.stage, 'open');
    for (const who of [next.player, next.resident]) {
      assert.ok(next.navigation(who).clear(near, opposite), 'The saved bridge is traversable');
      assert.equal(next.request(who.id, { type: 'claim-reward', targetId: 'town/council' }).ok, false);
    }
    assert.equal(surfaceAt(next.map, (near.x + opposite.x) / 2, (near.z + opposite.z) / 2).kind, 'bridge');
    assert.equal(next.actor(rowan.id).location, rowan.location);
    assert.equal(next.town.state.homes[cottage.house].owner, rowan.id);
    assert.deepEqual(next.living.account(next.player), w.living.account(a));
  });
  for (const asResident of [false, true]) {
    test(
      mapId +
        ' • ' +
        (asResident ? 'resident' : 'player') +
        ' furnishes a room, rests and exits the paired door',
      () => {
        const w = game(mapId),
          a = asResident ? w.resident : w.player;
        reach(w, a, 'town/council');
        perform(w, a, 'welcome-kit', 'town/council');
        const door = w.town.targets(a).find((f) => f.kind === 'door');
        reach(w, a, door.id);
        perform(w, a, 'enter', door.id);
        assert.equal(a.location, 'room:' + door.house);
        const fixture = (kind) => w.town.targets(a).find((f) => f.kind === kind);
        const exit = fixture('exit');
        perform(w, a, 'upgrade', exit.id);
        perform(w, a, 'place', 'town/self/' + a.id, { item: 'lamp' });
        const lamp = fixture('lamp');
        reach(w, a, lamp.id);
        perform(w, a, 'toggle', lamp.id);
        const cupboard = fixture('wardrobe');
        reach(w, a, cupboard.id);
        perform(w, a, 'change-clothes', cupboard.id);
        perform(w, a, 'create-pattern', cupboard.id);
        perform(w, a, 'apply-pattern', cupboard.id);
        const bed = fixture('cot');
        reach(w, a, bed.id);
        perform(w, a, 'lie-down', bed.id);
        assert.ok(w.town.blocked(a));
        const resumed = game(mapId, w.snapshot()),
          who = resumed.actor(a.id);
        assert.ok(resumed.town.blocked(who));
        assert.ok(resumed.town.state.objects.find((f) => f.id === lamp.id)?.lit);
        perform(resumed, who, 'get-up', 'town/self/' + a.id);
        reach(resumed, who, exit.id);
        perform(resumed, who, 'exit', exit.id);
        assert.equal(who.location, 'outdoors');
        assert.ok(Math.hypot(who.x - door.x, who.z - door.z) < 1);
      },
    );
  }
}

test('town facilities preserve authored arrival clearance and the plaza regression circuit', () => {
  for (const map of project.maps) {
    const world = game(map.id);
    const nav = world.navigation(world.player);
    for (const p of [map.player,...map.spawns,...(map.testStarts || [])]) assert.ok(nav.clear(p,p),p.id);
    if (map.id === 'garden-plaza') {
      assert.ok(nav.clear({x:-10.5,z:2},{x:11,z:2}));
      assert.ok(nav.clear({x:-10,z:2},{x:-10,z:1.25}));
      assert.ok(nav.clear({x:3,z:2},{x:3,z:-6}));
    }
  }
});
