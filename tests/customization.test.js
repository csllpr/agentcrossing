import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, restoreWorld } from '../sim/world.js';
import { attachResidents } from '../residents/index.js';

const template = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
const wardrobe = (actor) => 'town/self/' + actor.id;
const style = (targetId, appearance) => ({ type: 'set-appearance', targetId, appearance });

function walk(world, actor, targetId) {
  assert.equal(world.request(actor.id, { type: 'walk', targetId }).ok, true);
  for (let i = 0; i < 600 && actor.mode === 'walking'; i++) world.step(0.5);
  assert.equal(actor.mode, 'idle');
}

test('wardrobe composes actor and asset defaults, commits atomically and recovers authored selections', () => {
  const project = structuredClone(template);
  const map = project.maps.find((m) => m.id === 'garden-plaza');
  map.player.appearance = { headwear: 'none' };
  project.assets.find((a) => a.id === map.player.assetId).appearance = { topColor: 'clay' };
  const world = createWorld(project, map.id);
  const id = wardrobe(world.player);
  const edited = { headwear: 'beanie', topColor: 'lagoon', hairStyle: 'tuft' };
  assert.equal(world.actions('player').filter((a) => a.type === 'set-appearance' && a.targetId === id).length, 1);
  assert.equal(world.request('player', style(id, edited)).ok, true);
  assert.equal(world.request('player', style(id, { topColor: 'plum', headwear: 'missing' })).ok, false);
  assert.deepEqual(world.player.appearance, edited);
  assert.deepEqual(map.player.appearance, { headwear: 'none' });
  const resumed = restoreWorld(project, world.snapshot());
  const current = () => resumed.customization.subjects(resumed.player).find((s) => s.targetId === id);
  assert.equal(current().selection.hairStyle, 'tuft');
  assert.equal(current().authoredSelection.topColor, 'clay');
  assert.equal(resumed.request('player', style(id, { headwear: 'authored', topColor: 'authored' })).ok, true);
  assert.deepEqual(resumed.player.appearance, { headwear: 'none', hairStyle: 'tuft' });
  assert.equal(current().selection.topColor, 'clay');
  const invalid = resumed.snapshot();
  invalid.player.appearance = { decoration: 'shutters' };
  assert.throws(() => restoreWorld(project, invalid), /appearance/);
});

test('renovation and dye apply to one reachable placement and survive a save', () => {
  const project = structuredClone(template);
  const map = project.maps.find((m) => m.id === 'alder-bay');
  const bench = map.placements.find((p) => p.assetId === 'park-bench');
  const sister = map.placements.find((p) => p.assetId === bench.assetId && p.id !== bench.id);
  const house = map.placements.find((p) => p.assetId === 'house');
  const world = createWorld(project, map.id);
  const paint = style(bench.id, { dyeColor: 'rose' });
  assert.equal(world.request('player', paint).ok, false);
  walk(world, world.player, bench.id);
  assert.equal(world.request('player', paint).ok, true);
  assert.deepEqual(world.placements.find((p) => p.id === sister.id), sister);
  walk(world, world.player, house.id);
  assert.equal(world.request('player', paint).ok, false);
  const renovate = style(house.id, { style: 'timber', roofColor: 'indigo', decoration: 'shutters' });
  assert.equal(world.request('player', renovate).ok, true);
  const resumed = restoreWorld(project, world.snapshot());
  assert.deepEqual(resumed.placements.find((p) => p.id === bench.id).appearance, { dyeColor: 'rose' });
  assert.deepEqual(resumed.placements.find((p) => p.id === house.id).appearance, { ...house.appearance, ...renovate.appearance });
  const invalid = resumed.snapshot();
  invalid.placements.find((p) => p.id === bench.id).appearance = { dyeColor: 'unknown' };
  assert.throws(() => restoreWorld(project, invalid), /appearance/);
});

test('residents can accept wardrobe invitations and only the occupant can restyle a claimed cottage', () => {
  const world = createWorld(template, 'garden-plaza');
  const resident = world.resident;
  const house = world.placements.find((p) => p.assetId === 'house');
  attachResidents(world, () => ({ decide: (view) => view.invitation || { type: 'wait' } }));
  Object.assign(world.player, { x: resident.x, z: resident.z, y: resident.y });
  assert.equal(world.inviteAction(resident.id, style(wardrobe(resident), { topStyle: 'cardigan' })).ok, true);
  assert.equal(resident.appearance.topStyle, 'cardigan');
  assert.equal(world.request('player', style(wardrobe(resident), { topStyle: 'shirt' })).ok, false);
  // An expanded room is owned by the actor who paid for the upgrade.
  walk(world, world.player, 'town/door/' + house.id);
  assert.equal(world.request('player', { type: 'enter', targetId: 'town/door/' + house.id }).ok, true);
  const exit = 'town/' + house.id + '/exit';
  assert.equal(world.request('player', { type: 'upgrade', targetId: exit }).ok, true);
  assert.equal(world.request('player', { type: 'exit', targetId: exit }).ok, true);
  Object.assign(resident, { x: world.player.x, y: world.player.y, z: world.player.z });
  const repaint = style(house.id, { wallColor: 'rose' });
  assert.equal(world.request(resident.id, repaint).ok, false);
  assert.equal(world.request('player', repaint).ok, true);
});

test('an owned custom can keeps its dye across equipment changes, drops, pickup by another actor and save', () => {
  const project = structuredClone(template);
  const can = project.assets.find((a) => a.id === 'watering-can');
  project.assets.push({ ...can, id: 'tin-can-model', appearance: { dyeColor: 'indigo' } });
  const item = {
    id: 'tin-can', name: 'Tin watering can', icon: '♧', price: 5, durability: 8,
    actions: ['water'], appearanceAssetId: 'tin-can-model',
  };
  project.lifeKit = { ...project.lifeKit, items: { ...project.lifeKit?.items, [item.id]: item } };
  const map = project.maps.find((m) => m.id === 'garden-plaza');
  map.player.starterKit = [item.id, item.id, 'apple'];
  const world = createWorld(project, map.id);
  const [first, spare] = world.living.account(world.player).pockets;
  const dye = world.actions('player').find((a) => a.type === 'set-appearance' && a.instanceId === first.id);
  const change = { ...dye, appearance: { dyeColor: 'lagoon' } };
  const own = world.customization.subjects(world.player).find((s) => s.targetId === dye.targetId);
  assert.equal(own.asset.id, 'tin-can-model');
  assert.equal(own.authoredSelection.dyeColor, 'indigo');
  assert.equal(world.request('player', change).ok, true);
  assert.equal(world.request(world.resident.id, change).ok, false);
  assert.equal(spare.appearance, undefined);
  function pocketAction(type, stack) {
    const result = world.request('player', { type, targetId: 'life:pockets', ...(stack && { instanceId: stack.id }) });
    assert.ok(result.ok, result.reason);
  }
  pocketAction('equip', first);
  pocketAction('stow');
  pocketAction('equip', first);
  assert.deepEqual(world.living.equipped(world.player).appearance, { dyeColor: 'lagoon' });
  pocketAction('drop', first);
  assert.equal(world.request('player', change).ok, false);
  const ground = world.living.state.ground.find((g) => g.stack.id === first.id);
  const saved = world.snapshot();
  const invalid = structuredClone(saved);
  invalid.living.ground.find((g) => g.id === ground.id).stack.appearance = { topColor: 'rose' };
  assert.throws(() => restoreWorld(project, invalid), /ground items/);
  const resumed = restoreWorld(project, saved);
  const other = resumed.resident;
  Object.assign(other, { x: resumed.player.x, y: resumed.player.y, z: resumed.player.z });
  assert.equal(resumed.request(other.id, { type: 'pickup', targetId: ground.id }).ok, true);
  const canStack = resumed.living.account(other).pockets.find((p) => p.id === first.id);
  assert.deepEqual(canStack.appearance, { dyeColor: 'lagoon' });
  assert.equal(canStack.durability, 8);
  assert.equal(resumed.request(other.id, { ...dye, appearance: { dyeColor: 'authored' } }).ok, true);
  assert.equal(canStack.appearance, undefined);
});
