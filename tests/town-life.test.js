import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld } from '../sim/world.js';
import { attachResidents } from '../residents/index.js';
import { surfaceAt } from '../content/terrain.js';

const project = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));

// Follow real routes to interaction range. On each controller invitation the
// resident receives one decision opportunity and submits its own proposal.
function game(mapId, snapshot) {
  const w = createWorld(project, mapId);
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
  for (const builder of ['player', 'resident'])
    test(
      mapId + ' • ' + builder + ' builds a bridge, visits Shell Cay and restores a settled household',
      () => {
        const w = game(mapId),
          a = w[builder],
          r = builder === 'player' ? w.resident : w.player;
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
        go(a, 'rowan');
        use(a, 'visit', 'rowan');
        go(a, 'council');
        use(a, 'complete-goal', 'council');
        use(a, 'claim-reward', 'council');
        use(a, 'participate', 'council');
        const cottage = w.town.targets(a).find((f) => f.kind === 'door');
        reach(w, a, cottage.id);
        perform(w, a, 'recruit', cottage.id);
        const rowan = w.actor('rowan-visitor');
        assert.equal(rowan.location, 'room:' + cottage.house);
        const vacant = w.town.targets(a).find((f) => f.kind === 'door' && f.house !== cottage.house);
        reach(w, a, vacant.id);
        perform(w, a, 'relocate', vacant.id);
        perform(w, a, 'enter', vacant.id);
        assert.equal(a.location, rowan.location, 'Household, owner and contents move with the paired door');
        const exit = w.town.targets(a).find((f) => f.kind === 'exit');
        reach(w, a, exit.id);
        perform(w, a, 'exit', exit.id);
        assert.ok(Math.hypot(a.x - vacant.x, a.z - vacant.z) < 1);
        const saved = w.snapshot(),
          next = game(mapId, saved);
        assert.equal(next.town.state.works.stage, 'open');
        for (const who of [next.player, next.resident]) {
          if (who.location !== 'outdoors') {
            const door = next.town.targets(who).find((f) => f.kind === 'exit');
            reach(next, who, door.id);
            perform(next, who, 'exit', door.id);
          }
          assert.ok(next.navigation(who).clear(near, opposite), 'The saved bridge is traversable');
          reach(next, who, near.id);
          reach(next, who, opposite.id);
          assert.ok(Math.hypot(who.x - opposite.x, who.z - opposite.z) < 1.2);
          assert.equal(next.request(who.id, { type: 'claim-reward', targetId: 'town/council' }).ok, false);
        }
        assert.equal(
          surfaceAt(next.map, (near.x + opposite.x) / 2, (near.z + opposite.z) / 2).kind,
          'bridge',
        );
        assert.equal(next.actor(rowan.id).location, rowan.location);
        assert.equal(next.town.state.homes[cottage.house].owner, rowan.id);
        assert.deepEqual(next.living.account(next.actor(a.id)), w.living.account(a));
      },
    );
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
    for (const p of [map.player, ...map.spawns, ...(map.testStarts || [])]) assert.ok(nav.clear(p, p), p.id);
    if (map.id === 'garden-plaza') {
      assert.ok(nav.clear({ x: -10.5, z: 2 }, { x: 11, z: 2 }));
      assert.ok(nav.clear({ x: -10, z: 2 }, { x: -10, z: 1.25 }));
      assert.ok(nav.clear({ x: 3, z: 2 }, { x: 3, z: -6 }));
    }
  }
});

for (const id of ['garden-plaza', 'alder-bay'])
  for (const role of ['player', 'resident']) {
    test(
      id + ' • ' + role + ' uses traversal tools, moves furniture and safely reverses public works',
      () => {
        const w = game(id),
          a = w[role],
          other = a === w.player ? w.resident : w.player,
          self = 'town/self/' + a.id;
        for (const gait of ['run', 'sneak', 'walk']) {
          perform(w, a, 'pace', self, { gait });
          assert.equal(w.town.speed(a), { run: 1.65, sneak: 0.45, walk: 1 }[gait]);
        }
        reach(w, a, 'town/council');
        perform(w, a, 'permit', 'town/council');
        perform(w, a, 'welcome-kit', 'town/council');
        const shop = 'life:shop';
        reach(w, a, shop);
        for (const itemId of ['ladder', 'pole', 'fence-kit']) perform(w, a, 'buy', shop, { itemId });
        const equip = (id) => {
          const tool = w.living.account(a).pockets.find((s) => s.definitionId === id);
          perform(w, a, 'equip', 'life:pockets', { instanceId: tool.id });
          return tool.id;
        };
        for (const [kind, action, tool, side] of [
          ['cliff', 'climb', 'ladder', 1],
          ['bank', 'vault', 'pole', -1],
        ]) {
          const target = 'town/' + kind + '/' + side;
          reach(w, a, target);
          assert.equal(w.request(a.id, { type: action, targetId: target }).ok, false, 'Missing tool refused');
          const instance = equip(tool),
            before = w.living.equipped(a).durability,
            from = { x: a.x, z: a.z };
          perform(w, a, action, target);
          const far = w.town.targets(a).find((f) => f.kind === kind && f.side === -side);
          assert.ok(Math.hypot(a.x - far.x, a.z - far.z) < 0.01);
          assert.equal(w.living.equipped(a).id, instance);
          assert.equal(w.living.equipped(a).durability, before - 1);
          perform(w, a, action, far.id);
          assert.ok(Math.hypot(a.x - from.x, a.z - from.z) < 1.7);
        }
        const empty =
          id === 'garden-plaza' ? { x: -2, z: 8.1, rotation: 90 } : { x: -1, z: 14, rotation: 90 };
        Object.assign(a, empty);
        a.y = w.navigation(a).heightAt(a);
        for (const [verb, kind] of [
          ['lay-path', 'road'],
          ['shape-water', 'river'],
          ['shape-cliff', 'height'],
        ]) {
          perform(w, a, verb, self);
          const tile = w.town.targets(a).find((t) => t.kind === 'tile');
          assert.equal(surfaceAt(w.map, tile.x, tile.z).kind, kind);
          perform(w, a, 'remove-path', tile.id);
          assert.equal(
            w.map.terrain.features.some((s) => s.id === tile.featureId),
            false,
          );
        }
        perform(w, a, 'place', self, { item: 'fence-kit' });
        const fence = w.town.targets(a).find((f) => f.kind === 'fence');
        assert.equal(w.navigation(a).clear(fence, fence), false);
        reach(w, a, fence.id);
        perform(w, a, 'remove', fence.id);
        assert.equal(w.navigation(a).clear(fence, fence), true);
        Object.assign(a, empty);
        perform(w, a, 'place', self, { item: 'chair' });
        const chair = w.town.targets(a).find((f) => f.kind === 'chair' && f.owner === a.id);
        reach(w, a, chair.id);
        perform(w, a, 'rotate', chair.id);
        const oldX = chair.x,
          oldZ = chair.z;
        perform(w, a, 'push', chair.id);
        perform(w, a, 'pull', chair.id);
        assert.ok(Math.hypot(chair.x - oldX, chair.z - oldZ) < 0.01);
        perform(w, a, 'sit', chair.id);
        Object.assign(other, { x: a.x, z: a.z, y: a.y, location: a.location });
        assert.equal(w.request(other.id, { type: 'sit', targetId: chair.id }).ok, false);
        perform(w, a, 'stand', self);
        perform(w, other, 'sit', chair.id);
        perform(w, other, 'stand', 'town/self/' + other.id);
        perform(w, a, 'remove', chair.id);
      },
    );
  }

test('store validation refuses conflicting seats, damaged funding, possessions in missing homes and unsupported town records', async (t) => {
  const { slotStore } = await import('../content/slots.js');
  const { restoreWorld } = await import('../sim/world.js');
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const folder = await mkdtemp(join(tmpdir(), 'crossing-civic-write-'));
  t.after(() => rm(folder, { force: true, recursive: true }));
  const w = game('alder-bay'),
    a = w.player,
    r = w.resident,
    bench = 'town/bench/square-bench';
  reach(w, a, bench);
  perform(w, a, 'sit', bench);
  reach(w, r, bench);
  w.actions(r.id);
  const base = w.snapshot();
  const store = slotStore(folder, restoreWorld);
  const first = await store.create({
    template: { id: 'bay', mapId: w.map.id, name: w.map.name },
    templateRevision: 'r1',
    project,
    snapshot: base,
  });
  const prior = await store.load(first.id);
  for (const corrupt of [
    (s) => (s.town.version = 3),
    (s) => (s.terrain.features[0].name += ' unexpected drift'),
    (s) => (s.town.people[r.id].seat = structuredClone(s.town.people.player.seat)),
    (s) => (s.player.location = 'room:missing'),
    (s) => (s.player.x = w.map.width),
    (s) => (s.player.location = 'room:post-cottage'),
    (s) => (s.town.entrances['post-cottage'] = 'mint-cottage'),
    (s) => (s.town.works = { stage: 'ready', funds: 10, builder: null, contributions: { [r.id]: 5 } }),
    (s) => (s.town.works.builder = 'absent-builder'),
    (s) => (s.town.guest = { status: 'settled', home: 'post-cottage' }),
    (s) => (s.town.people.player.paidDay = s.day + 1),
    (s) => (s.living.chests['town/missing/chest'] = []),
    (s) => (s.town.roles['nobody'] = 'builder'),
    (s) => s.town.changes.push({ kind: 'river', id: 'no-site', x: 0, z: 0, width: 1.15, depth: 1.15 }),
  ]) {
    const candidate = structuredClone(base);
    corrupt(candidate);
    await assert.rejects(store.save(first.id, first.revision, candidate), { status: 422 });
  }
  assert.deepEqual(await store.load(first.id), prior);
});

test('Backstage refuses facilities in a dwelling, on an arrival, or on an unusable bank or ledge', async () => {
  const { townSites } = await import('../content/town-kit.js');
  const { validateProject } = await import('../content/index.js');
  const p = structuredClone(project),
    m = p.maps.find((m) => m.id === 'alder-bay');
  m.townSites = townSites(m);
  assert.deepEqual(validateProject(p), []);
  for (const [site, point, message] of [
    ['council', m.placements.find((p) => p.id === 'post-cottage'), /clear ground/],
    ['pier', m.testStarts.find((s) => s.id === 'harbour-landing'), /arrivals/],
    ['crossing', m.player, /open river/],
    ['cliff', m.player, /two clear ledges/],
  ]) {
    const save = m.townSites[site];
    m.townSites[site] = { x: point.x, z: point.z };
    assert.ok(validateProject(p).some((d) => message.test(d.message)));
    m.townSites[site] = save;
  }
});

test('private cottage storage establishes ownership, preserves exact instances and refuses another actor', () => {
  const w = game('garden-plaza'),
    owner = w.player,
    other = w.resident,
    door = 'town/door/house-01',
    chest = 'town/house-01/chest';
  reach(w, owner, door);
  perform(w, owner, 'enter', door);
  reach(w, owner, chest);
  const item = structuredClone(w.living.account(owner).pockets[0]);
  perform(w, owner, 'store', chest, { instanceId: item.id });
  assert.equal(w.town.state.homes['house-01'].owner, owner.id);
  reach(w, other, door);
  perform(w, other, 'enter', door);
  reach(w, other, chest);
  assert.equal(
    w.actions(other.id).some((action) => action.targetId === chest),
    false,
  );
  assert.equal(w.request(other.id, { type: 'retrieve', targetId: chest, instanceId: item.id }).ok, false);
  const loaded = game(w.map.id, w.snapshot());
  reach(loaded, loaded.player, door);
  perform(loaded, loaded.player, 'enter', door);
  reach(loaded, loaded.player, chest);
  perform(loaded, loaded.player, 'retrieve', chest, { instanceId: item.id });
  assert.deepEqual(
    loaded.living.account(loaded.player).pockets.find((i) => i.id === item.id),
    item,
  );
});

test('insufficient public and private payments leave the survey, room size, balance and inventory intact', () => {
  const w = game('garden-plaza'),
    a = w.player;
  const account = w.living.account(a);
  assert.ok(w.living.trade(a, { coins: -account.balance }).ok);
  reach(w, a, 'town/bank/-1');
  perform(w, a, 'propose', 'town/bank/-1');
  const survey = structuredClone(w.town.state.works),
    possessions = structuredClone(account.pockets);
  assert.equal(w.request(a.id, { type: 'fund', targetId: 'town/bank/-1' }).ok, false);
  assert.deepEqual(w.town.state.works, survey);
  reach(w, a, 'town/door/house-01');
  perform(w, a, 'enter', 'town/door/house-01');
  assert.equal(w.request(a.id, { type: 'upgrade', targetId: 'town/house-01/exit' }).ok, false);
  assert.equal(w.town.state.homes['house-01'].expanded, false);
  assert.equal(account.balance, 0);
  assert.deepEqual(account.pockets, possessions);
});

test('a town role, clothing and visitor remain distinct after an ordinary save', async () => {
  const w = game('garden-plaza'),
    a = w.player;
  reach(w, a, 'town/council');
  perform(w, a, 'permit', 'town/council');
  const next = game(w.map.id, w.snapshot());
  assert.equal(next.town.state.roles[a.id], 'builder');
  const { rowanModel } = await import('../client/rowan.js'),
    { disposeTree } = await import('../client/geometry.js');
  const model = rowanModel();
  assert.equal(model.userData.arms.length, 2);
  assert.equal(model.userData.legs.length, 2);
  assert.ok(model.userData.grip.parent === model.userData.arms[0]);
  disposeTree(model);
});

for (const mapId of ['garden-plaza', 'alder-bay']) {
  test(mapId + ' • two people approaching a counter keep separate standing room after Continue', () => {
    const world = game(mapId),
      robin = world.resident;
    Object.assign(world.player, { x: robin.x, z: robin.z, y: robin.y });
    const walk = { type: 'walk', targetId: 'life:shop' };
    assert.ok(world.inviteAction(robin.id, walk).ok);
    assert.ok(world.request(world.player.id, walk).ok);
    world.step(0.3);
    const restored = game(mapId, world.snapshot());
    for (let n = 0; n < 500 && [restored.player, restored.resident].some((a) => a.mode === 'walking'); n++)
      restored.step(0.3);
    const separation = Math.hypot(
      restored.player.x - restored.resident.x,
      restored.player.z - restored.resident.z,
    );
    assert.ok(separation >= 0.64 && restored.canTalk(robin.id));
    for (const actor of [restored.player, restored.resident])
      assert.ok(restored.actions(actor.id).some((a) => a.type === 'buy'));
  });
}
