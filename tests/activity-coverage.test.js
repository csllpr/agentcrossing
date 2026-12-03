import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, restoreWorld } from '../sim/world.js';
import { attachResidents } from '../residents/index.js';

const shipped = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));

// Co-locate the scenario actors at an authored arrival. Every subsequent move is
// a simulated walk along a planned route. Invitations exercise the same bounded
// observation and fresh-token path as a player choosing a resident in the notebook.
function scenario(mapId, asResident, kit) {
  const project = structuredClone(shipped);
  const map = project.maps.find((m) => m.id === mapId);
  const r = map.spawns[0];
  Object.assign(r, { x: map.player.x, z: map.player.z, rotation: map.player.rotation });
  if (kit) {
    r.equipment = kit;
    map.player.starterKit = kit;
  }
  let world = createWorld(project, mapId);
  const connect = () =>
    attachResidents(world, () => ({ decide: (view) => view.invitation || { type: 'wait' } }));
  let detach = connect();
  world.clock.setScale(0);
  const actor = () => (asResident ? world.resident : world.player);
  const other = () => (asResident ? world.player : world.resident);
  const account = (who) => world.living.account(who);
  const count = (id, who = actor()) =>
    account(who).pockets.reduce((n, s) => n + (s.definitionId === id ? s.count : 0), 0);
  function send(who, action) {
    return who === world.player ? world.request(who.id, action) : world.inviteAction(who.id, action);
  }
  function go(targetId) {
    for (const who of [world.resident, world.player]) {
      const result = send(who, { type: 'walk', targetId });
      assert.ok(result.ok, targetId + ' ' + result.reason);
    }
    for (let i = 0; i < 600 && [world.player, world.resident].some((a) => a.mode === 'walking'); i++)
      world.step(0.5);
    assert.ok(world.canTalk(world.resident.id), 'Both arrived within speaking range at ' + targetId);
  }
  function act(type, fields = {}, expected = true, who = actor()) {
    const option = world
      .actions(who.id)
      .find((a) => a.type === type && Object.entries(fields).every(([key, v]) => a[key] === v));
    assert.ok(option, 'Missing ' + type + ' ' + JSON.stringify(fields) + ' for ' + who.id);
    const result = send(who, option);
    assert.equal(result.ok, expected, type + ': ' + result.reason);
    return result;
  }
  function equip(id, who = actor()) {
    const item = account(who).pockets.find((s) => s.definitionId === id);
    assert.ok(item, id);
    if (account(who).held !== item.id) act('equip', { instanceId: item.id }, true, who);
  }
  function reload() {
    const snapshot = JSON.parse(JSON.stringify(world.snapshot()));
    detach();
    world = restoreWorld(project, snapshot);
    detach = connect();
    return world;
  }
  return {
    get w() {
      return world;
    },
    actor,
    other,
    account,
    count,
    send,
    go,
    act,
    equip,
    reload,
  };
}

for (const { id } of shipped.maps)
  for (const npc of [false, true]) {
    const title = id + ' ' + (npc ? 'resident' : 'player');

    test(
      title +
        ' splits, stacks, drops and retrieves instances, harvests finite resources and transplants a tree',
      () => {
        const g = scenario(id, npc),
          { go, act, equip, count } = g;
        go('life:orchard');
        act('pick', { targetId: 'life:orchard' });
        const apple = g.account(g.actor()).pockets.find((s) => s.definitionId === 'apple');
        act('split', { instanceId: apple.id });
        act('stack', { instanceId: apple.id });
        act('shake');
        act('shake', {}, false);
        let drop = g.w.living.state.ground.at(-1);
        const n = count('apple');
        act('pickup', { targetId: drop.id });
        assert.equal(count('apple'), n + 2);
        const axe = g.account(g.actor()).pockets.find((s) => s.definitionId === 'axe');
        act('drop', { instanceId: axe.id });
        drop = g.w.living.state.ground.at(-1);
        assert.equal(drop.stack.id, axe.id);
        act('pickup', { targetId: drop.id });
        equip('shovel');
        act('uproot', {}, false);
        act('eat', { itemId: 'apple' });
        act('uproot');
        assert.equal(count('sapling'), 1);
        const orchard = { ...g.w.living.state.sites.find((s) => s.kind === 'orchard') };
        go('life:dig');
        act('dig');
        act('fill');
        act('dig');
        act('bury', { itemId: 'apple' });
        act('excavate');
        act('transplant', {}, false);
        act('eat', { itemId: 'apple' });
        act('transplant', { targetId: 'life:dig' });
        assert.equal(count('sapling'), 0);
        assert.equal(g.account(g.actor()).energy, 0);
        g.reload();
        const moved = g.w.living.state.sites.find((s) => s.kind === 'orchard');
        assert.notDeepEqual([moved.x, moved.z], [orchard.x, orchard.z]);
        go('life:quarry');
        for (let i = 0; i < 3; i++) {
          act('strike');
          act('pickup', { targetId: g.w.living.state.ground.at(-1).id });
        }
        act('strike', {}, false);
        assert.equal(count('ore'), 3);
      },
    );

    test(
      title + ' grows two watered crops and cross-pollinates flowers, learns a finish and redeems a reward',
      () => {
        const g = scenario(id, npc, [
          'watering-can',
          'seed',
          'rose',
          'daisy',
          'chair',
          'dye',
          'festival-token',
        ]);
        g.go('life:shop');
        g.act('redeem');
        assert.equal(g.count('ticket'), 1);
        g.go('life:workshop');
        g.act('learn', { recipeId: 'blue-chair' });
        g.act('customize', { recipeId: 'blue-chair' });
        assert.equal(g.count('blue-chair'), 1);
        assert.equal(g.count('chair'), 0);
        g.go('life:patch');
        g.act('sow', {}, false);
        g.act('weed');
        g.act('sow');
        for (const itemId of ['rose', 'daisy']) g.act('plant', { itemId });
        g.equip('watering-can');
        g.act('water', { targetId: 'life:patch' });
        function nextDay() {
          const day = g.w.day;
          g.w.clock.setScale(3600);
          for (let i = 0; i < 25 && g.w.day === day; i++) g.w.step(1);
          assert.equal(g.w.day, day + 1);
          g.w.clock.setScale(0);
        }
        nextDay();
        assert.equal(g.w.living.state.plot.stage, 1);
        g.act('pick', { itemId: 'hybrid' });
        g.act('water', { targetId: 'life:patch' });
        g.reload();
        nextDay();
        g.act('harvest');
        assert.equal(g.count('crop'), 2);
        assert.equal(g.count('hybrid'), 1);
      },
    );

    test(
      title + ' plays, exchanges mail, returns property and resumes a promised errand exactly once',
      () => {
        const g = scenario(id, npc),
          { go, act } = g;
        go('life:green');
        for (const kind of ['read', 'music', 'sing', 'exercise']) {
          act(kind, { targetId: 'life:green' });
          act('observe', {}, true, g.other());
          act('join', {}, true, g.other());
          assert.equal(g.w.living.state.green.members.length, 2);
          act('leave');
          act('leave', {}, true, g.other());
          assert.equal(g.w.living.state.green, null);
        }
        go('life:mailbox');
        act('notice');
        act('send', { instanceId: g.other().id });
        const letter = g.account(g.other()).mail.at(-1);
        act('read', { instanceId: letter.id }, true, g.other());
        assert.ok(letter.read);
        // Claim the marked ground parcel before inviting the owner to take it back.
        const pouch = 'life:lost-pouch';
        go(pouch);
        act('pickup', { targetId: pouch });
        act('return', { targetId: 'life:person-' + g.other().id });
        assert.equal(g.count('lost-pouch'), 0);
        go('life:green');
        const person = () => ({ targetId: 'life:person-' + g.other().id });
        const guest = () => ({ targetId: 'life:person-' + g.actor().id });
        act('emote', person());
        act('request', guest(), true, g.other());
        act('decline', person());
        act('request', guest(), true, g.other());
        act('answer', person());
        const before = g.count('apple', g.other());
        g.reload();
        act('deliver', person());
        assert.equal(g.count('apple', g.other()), before + 1);
        g.reload();
        assert.equal(g.w.living.state.favours.at(-1).status, 'delivered');
        assert.ok(!g.w.actions(g.actor().id).some((a) => a.type === 'deliver'));
        act('give', { ...guest(), itemId: 'apple' }, true, g.other());
        assert.equal(g.count('apple', g.other()), before);
      },
    );

    test(
      title +
        ' competes for the last fish, registers the catch, rejects duplicate donations and collects a saved order once',
      () => {
        const g = scenario(id, npc, ['rod', 'bait', 'fish']),
          { go, act } = g;
        go('life:shop');
        act('browse');
        act('order', { itemId: 'crop' });
        const order = g.w.living.state.orders[0],
          coins = g.account(g.actor()).balance;
        g.w.step(3);
        g.reload();
        assert.equal(g.account(g.actor()).balance, coins);
        act('collect', { instanceId: order.id }, false);
        g.w.step(7.1);
        act('collect', { instanceId: order.id });
        assert.equal(g.count('crop'), 1);
        g.reload();
        assert.equal(g.w.living.state.orders.length, 0);
        go('life:stream');
        g.equip('rod');
        g.equip('rod', g.other());
        act('bait');
        const fish = g.w.living.state.fish;
        for (let i = 1; i < fish; i++) {
          act('cast');
          g.w.step(3.1);
          act('hook');
          act('reel');
        }
        const contestants = [g.actor(), g.other()];
        for (const a of contestants) act('cast', {}, true, a);
        g.w.step(3.1);
        for (const a of contestants) act('hook', {}, true, a);
        const loserBefore = g.count('fish', g.other());
        act('reel');
        act('reel', {}, false, g.other());
        assert.equal(g.count('fish', g.other()), loserBefore);
        assert.equal(g.w.living.state.fish, 0);
        go('life:museum');
        act('register', { itemId: 'fish' });
        act('donate', { itemId: 'fish' });
        g.reload();
        const still = g.count('fish');
        act('donate', { itemId: 'fish' }, false);
        assert.equal(g.count('fish'), still);
        assert.match(act('display').reason, /minnow/i);
      },
    );

    test(title + ' keeps full pockets and finite market stock unchanged on a rejected purchase', () => {
      const g = scenario(
        id,
        npc,
        Array.from({ length: 18 }, () => 'watering-can'),
      );
      g.go('life:shop');
      const before = structuredClone(g.account(g.actor()));
      const stock = g.w.living.state.stock.seed;
      assert.match(g.act('buy', { itemId: 'seed' }, false).reason, /full/i);
      assert.deepEqual(g.account(g.actor()), before);
      assert.equal(g.w.living.state.stock.seed, stock);
    });
  }
