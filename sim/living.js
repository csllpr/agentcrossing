import {
  lifeItems,
  lifeRecipes,
  starterStock,
  requiredTool,
  toolSupports,
  marketProvider,
} from '../content/living.js';
import { createSites } from './living-sites.js';
import { pocketStore, good, refusal, POCKET_LIMIT, STACK_LIMIT, receive } from './pockets.js';
import { economyActions, storageActions } from './living-economy.js';
import { fieldActions, personalField, socialActions, advanceField } from './living-field.js';
import { surfaceAt } from '../content/terrain.js';
import { createNavigation, distance } from './spatial.js';

import { validateLivingSnapshot } from './living-snapshot.js';

export function createLiving(world, project) {
  const kit = project.lifeKit || {};
  const state = {
    version: 1,
    next: 0,
    items: structuredClone({ ...lifeItems, ...kit.items }),
    recipes: structuredClone({ ...lifeRecipes, ...kit.recipes }),
    sites: createSites(world, project),
    actors: {},
    ground: [],
    storage: [],
    chests: {},
    stock: { ...starterStock, ...kit.stock },
    stockQuota: { ...starterStock, ...kit.stock },
    merchant: { ...marketProvider },
    ledger: [],
    orders: [],
    day: world.day || 1,
    fruit: 3,
    timber: 3,
    ore: 3,
    trunk: 'tree',
    plot: { weed: true, seed: false, stage: 0, wet: false, flowers: [] },
    pit: { open: false, fossil: true, buried: null },
    museum: {},
    fish: 2,
    bugs: 2,
    creatures: 2,
    balloon: true,
    favours: [],
    green: null,
    random: 23569,
  };
  const store = pocketStore(state);
  const nav = createNavigation(world.map, project.assets);
  const navigation = (actor) => world.navigation?.(actor) || nav;
  const { account, equipped, trade, wear } = store;
  function addActor(actor) {
    const isPlayer = actor === world.player;
    const kit = (isPlayer ? actor.starterKit : actor.equipment) ?? [
      ...(isPlayer || actor.toolAssetId === 'watering-can' ? ['watering-can'] : []),
      'apple',
      'shovel',
      'axe',
      'seed',
      'bait',
    ];
    state.actors[actor.id] = {
      balance: 60,
      pockets: [],
      held: null,
      energy: 0,
      recipes: [],
      journal: [],
      mail: [],
      relationships: {},
      cast: null,
      swimming: false,
      diving: false,
      emote: null,
    };
    for (const entry of kit) {
      const id = typeof entry === 'string' ? entry : entry.definitionId;
      const result = trade(actor, { give: { [id]: entry.count || 1 } });
      if (!result.ok) throw new Error('Starter kit: ' + result.reason);
    }
    if (!isPlayer) {
      const first = account(actor).pockets.find((s) => state.items[s.definitionId]?.durability);
      account(actor).held = first?.id || null;
    }
  }
  for (const actor of [world.player, ...world.residents]) addActor(actor);
  if (world.resident) {
    state.pouchOwner = null;
    const p = state.sites.find((t) => t.kind === 'mailbox');
    if (p)
      state.ground.push({
        id: 'life:lost-pouch',
        x: p.x + 0.45,
        z: p.z + 0.4,
        location: 'outdoors',
        stack: { id: 'item-' + ++state.next, definitionId: 'lost-pouch', count: 1 },
      });
  }
  const site = (kind) => state.sites.find((s) => s.kind === kind);
  const nextId = () => 'item-' + ++state.next;
  const fmt = (id) => state.items[id]?.name || id;
  const ctx = { world, state, ...store, site, nextId, fmt, addActor };
  function targets(actor) {
    const room = actor?.location || 'outdoors';
    return [
      ...(room === 'outdoors' ? state.sites : []),
      ...state.ground
        .filter((d) => d.location === room)
        .map((d) => ({ ...d, kind: 'loose', name: fmt(d.stack.definitionId), width: 0.2, depth: 0.2 })),
    ];
  }
  function close(actor, target) {
    if (target.placementId) return world.distanceTo(actor, target.placementId) <= 1.7;
    return distance(actor, target) <= 1.85 && navigation(actor).terrainConnected(actor, target);
  }
  function uses(actor, type, form) {
    const held = equipped(actor),
      definition = held && state.items[held.definitionId];
    return (
      toolSupports(definition, type, form) && (type === 'water' ? held.durability > 0 : held.durability !== 0)
    );
  }
  function entries(actor, targetFilter) {
    if (!account(actor)) addActor(actor);
    const out = [];
    const a = account(actor);
    let targetId = 'life:pockets';
    const add = (type, label, run, fields = {}) => {
      const tool = requiredTool(type, targetId);
      const requirement = tool ? { requiredTool: tool, available: uses(actor, type, tool) } : {};
      out.push({ action: { type, targetId, label, ...fields, ...requirement }, run });
    };
    const ownInstance = (s) => ({ instanceId: s.id });
    if (!targetFilter || targetFilter === targetId) {
      personalField(ctx, actor, add);
      if (a.held && !a.swimming)
        add('stow', 'Stow held tool', () => {
          a.held = null;
          return good('Tool stowed.');
        });
      for (const s of a.pockets) {
        const id = s.definitionId;
        if ((state.items[id].durability || id === 'swimwear') && s.id !== a.held && !a.swimming)
          add(
            'equip',
            'Equip ' + fmt(id),
            () => {
              if (s.durability === 0) return refusal('This tool is broken. Replace it at the market.');
              a.held = s.id;
              return good('Equipped ' + fmt(id) + '.');
            },
            ownInstance(s),
          );
        if (['apple', 'dish', 'crop'].includes(id))
          add(
            'eat',
            'Eat ' + fmt(id),
            () => {
              const r = trade(actor, { take: { [id]: 1 } });
              if (!r.ok) return r;
              a.energy += id === 'dish' ? 3 : 1;
              return good('Energy is now ' + a.energy + '.');
            },
            { itemId: id },
          );
        if (!(a.swimming && s.id === a.held))
          add(
            'drop',
            'Drop ' + fmt(id),
            () => {
              const stack = a.pockets.splice(a.pockets.indexOf(s), 1)[0];
              if (s.id === a.held) a.held = null;
              state.ground.push({
                id: 'life:drop-' + ++state.next,
                x: actor.x,
                z: actor.z,
                location: actor.location || 'outdoors',
                stack,
              });
              return good('Dropped ' + fmt(id) + '.');
            },
            ownInstance(s),
          );
        if (s.count > 1)
          add(
            'split',
            'Split ' + fmt(id) + ' stack',
            () => {
              if (a.pockets.length >= POCKET_LIMIT) return refusal('Free one pocket to split the stack.');
              s.count--;
              a.pockets.push({ ...s, id: nextId(), count: 1 });
              return good('Separated one ' + fmt(id) + '.');
            },
            ownInstance(s),
          );
        const other = a.pockets.find(
          (v) => v !== s && v.definitionId === id && v.count < STACK_LIMIT && !state.items[id].durability,
        );
        if (other)
          add(
            'stack',
            'Stack ' + fmt(id),
            () => {
              const n = Math.min(s.count, STACK_LIMIT - other.count);
              s.count -= n;
              other.count += n;
              if (!s.count) a.pockets.splice(a.pockets.indexOf(s), 1);
              return good('Stacks combined.');
            },
            ownInstance(s),
          );
      }
    }
    for (const t of targets(actor)) {
      if (targetFilter && t.id !== targetFilter) continue;
      if (!close(actor, t) && !(t.kind === 'stream' && a.swimming && distance(actor, t) < 3)) continue;
      targetId = t.id;
      if (t.kind === 'loose') {
        const ground = state.ground.find((d) => d.id === t.id);
        add('pickup', 'Pick up ' + t.name, () => {
          const result = receive(a, ground.stack);
          if (result.ok) {
            if (!state.pouchOwner && ground.stack.definitionId === 'lost-pouch')
              state.pouchOwner = actor === world.player ? world.resident.id : world.player.id;
            state.ground.splice(state.ground.indexOf(ground), 1);
          }
          return result;
        });
      } else {
        economyActions(ctx, actor, t, add);
        fieldActions(ctx, actor, t, add);
      }
    }
    for (const other of [world.player, ...world.residents]) {
      if (
        other === actor ||
        (other.location || 'outdoors') !== (actor.location || 'outdoors') ||
        distance(actor, other) > 1.65 ||
        !navigation(actor).terrainConnected(actor, other)
      )
        continue;
      targetId = 'life:person-' + other.id;
      if (!targetFilter || targetFilter === targetId) socialActions(ctx, actor, other, add);
    }
    return out;
  }
  function request(actor, action) {
    if (!action?.targetId?.startsWith('life:')) return null;
    const match = entries(actor, action.targetId).find(
      ({ action: offered }) =>
        offered.type === action.type &&
        ['itemId', 'instanceId', 'recipeId'].every((k) => offered[k] === action[k]),
    );
    if (!match) return refusal('Move closer or check what is available here.');
    if (match.action.available === false)
      return refusal('Equip a working ' + fmt(match.action.requiredTool) + ' that supports this action.');
    const result = match.run();
    if (result.ok) {
      const a = account(actor);
      if (a.cast && equipped(actor)?.id !== a.cast.toolId) a.cast = null;
      const find =
        action.type === 'eat'
          ? action.itemId
          : action.type === 'reel'
            ? 'fish'
            : action.type === 'catch'
              ? action.targetId === 'life:stream'
                ? 'creature'
                : 'bug'
              : {
                  identify: 'fossil',
                  excavate: 'unassessed',
                  shoot: 'present',
                  unwrap: 'art',
                  harvest: 'crop',
                }[action.type];
      a.gesture = { type: action.type, ...(find ? { find } : {}), until: world.time + 1.1 };
    }
    return result;
  }
  function step(dt) {
    if ((world.day || 1) > state.day) {
      const delta = world.day - state.day;
      state.day = world.day;
      if (state.trunk === 'tree') state.fruit = 3;
      state.ore = 3;
      state.fish = 2;
      state.creatures = 2;
      state.bugs = 2;
      state.balloon = true;
      state.pit.fossil = true;
      for (const [id, n] of Object.entries(state.stockQuota))
        state.stock[id] = Math.max(n, state.stock[id] || 0);
      if (state.plot.wet) {
        if (state.plot.seed) state.plot.stage = Math.min(2, state.plot.stage + delta);
        if (
          state.plot.flowers.includes('rose') &&
          state.plot.flowers.includes('daisy') &&
          !state.plot.flowers.includes('hybrid')
        )
          state.plot.flowers.push('hybrid');
        state.plot.wet = false;
      }
    }
    advanceField(ctx, dt);
  }
  function restore(data) {
    validateLivingSnapshot(data, world, project);
    const migrated = structuredClone(data);
    if (!migrated.merchant) {
      const net = migrated.ledger.reduce((sum, row) => sum + row.coins, 0);
      const openingBalance = Math.max(marketProvider.balance, net);
      migrated.merchant = { ...marketProvider, openingBalance, balance: openingBalance - net };
    }
    Object.assign(state, migrated);
  }
  function roomEntries(actor, targetId) {
    const result = [];
    const storage = (state.chests[targetId] ||= []);
    storageActions(ctx, actor, storage, (type, label, run, fields = {}) =>
      result.push({ action: { type, targetId, label, ...fields }, run }),
    );
    return result;
  }
  function swimMove(actor, dt, input) {
    const a = account(actor);
    if (!a?.swimming) return false;
    actor.moving = false;
    const len = Math.hypot(input.x, input.z);
    if (!len || !Number.isFinite(len)) return true;
    const speed = (1.8 * dt) / Math.max(1, len);
    const x = actor.x + input.x * speed,
      z = actor.z + input.z * speed;
    const surface = surfaceAt(world.map, x, z);
    if (surface.kind === 'river') {
      Object.assign(actor, {
        x,
        z,
        y: surface.height - (a.diving ? 2.35 : 0.5),
        rotation: (Math.atan2(input.x, input.z) * 180) / Math.PI,
        moving: true,
      });
    }
    return true;
  }
  return {
    obstacles: (location) =>
      location === 'outdoors'
        ? state.sites.filter((t) => t.footprint && (t.kind !== 'orchard' || state.trunk !== 'empty'))
        : [],
    swimMove,
    storageActions: (actor, id) => roomEntries(actor, id).map((e) => e.action),
    storageRequest: (actor, action) =>
      roomEntries(actor, action.targetId)
        .find((e) => e.action.type === action.type && e.action.instanceId === action.instanceId)
        ?.run() || refusal('Item unavailable.'),
    state,
    account,
    equipped,
    trade,
    uses,
    wear,
    targets,
    addActor,
    actions: (actor) => entries(actor).map((e) => e.action),
    request,
    step,
    snapshot: () => structuredClone(state),
    restore,
  };
}
