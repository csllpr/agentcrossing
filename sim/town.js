import { validateTownSnapshot, validateTownOccupancy } from './town-snapshot.js';
import { COTTAGE_STEP } from '../content/plaza-paths.js';
import { appearanceModel } from '../content/appearance.js';
import { containsFeature, surfaceAt } from '../content/terrain.js';
import { crossingDeck, furniture, overlap, siteNames, townSites } from '../content/town-kit.js';
import { createNavigation, distance, edgeDistance } from './spatial.js';

const OUT = 'outdoors';
const CAY = 'shell-cay';
const ok = (reason) => ({ ok: true, reason });
const no = (reason) => ({ ok: false, reason });
const locationOf = (actor) => actor.location || OUT;
const site = (id, kind, name, x, z, width, depth, location = OUT, props = {}) => ({
  id: 'town/' + id,
  kind,
  name,
  x,
  z,
  width,
  depth,
  footprint: [width, depth],
  rotation: 0,
  location,
  ...props,
});
const initialState = () => ({
  version: 1,
  next: 1,
  entrances: {},
  objects: [],
  homes: {},
  people: {},
  returns: {},
  changes: [],
  works: { stage: 'survey', funds: 0, contributions: {}, builder: null },
  guest: { status: 'camping', home: null },
  roles: {},
});
const pointFrom = (actor, metres) => {
  const a = (actor.rotation * Math.PI) / 180;
  return { x: actor.x + metres * Math.sin(a), z: actor.z + metres * Math.cos(a) };
};
function box(f) {
  const r = (f.rotation * Math.PI) / 180;
  return { ...f, hx: f.width / 2, hz: f.depth / 2, cos: Math.cos(r), sin: Math.sin(r) };
}
const roomId = (house) => 'room:' + house;
const roomSize = (expanded) => ({ width: expanded ? 12 : 8, depth: 8 });

// Durable changes own their IDs independently of the authored terrain. Rebuilding
// navigation after each construction also invalidates per-room route caches.
export function createTown(world, project) {
  const { map } = world;
  const sites = townSites(map);
  const enabled = Boolean(sites.council);
  const modelByAsset = new Map(project.assets.map((a) => [a.id, appearanceModel(a)]));
  const cottages = map.placements.filter((p) => modelByAsset.get(p.assetId) === 'cottage');
  if (map.id === 'garden-plaza' && cottages.length < 2 && !map.placements.some((p) => p.id === 'guest-lodge')) {
    // Older plaza templates have one authored cottage and a built-in spare plot.
    cottages.push({
      id: 'guest-lodge',
      name: 'Guest lodge',
      assetId: 'house',
      x: 11.65,
      z: 8.0,
      rotation: 180,
      lodge: true,
    });
  }
  let state = initialState();
  let revision = 0;
  const navCache = new Map();
  const fixtureCache = new Map();

  function changed() {
    revision++;
    navCache.clear();
    fixtureCache.clear();
    world.refreshNavigation?.();
  }
  function person(a) {
    return (state.people[a.id] ||= {
      gait: 'walk',
      seat: null,
      outfit: 'Everyday',
      pattern: 'Honeycomb',
      starter: false,
      shells: 0,
      shellDay: 0,
      goalDay: 0,
      goalProgress: false,
      paidDay: 0,
      eventDay: 0,
    });
  }
  function home(id) {
    return (state.homes[id] ||= { owner: null, expanded: false, finish: 'Honeycomb' });
  }
  function door(h) {
    const r = (h.rotation * Math.PI) / 180;
    return site(
      'door/' + h.id,
      'door',
      h.name || 'Cottage door',
      h.x + COTTAGE_STEP.x * Math.cos(r) + COTTAGE_STEP.z * Math.sin(r),
      h.z - COTTAGE_STEP.x * Math.sin(r) + COTTAGE_STEP.z * Math.cos(r),
      0.35,
      0.35,
      OUT,
      { house: h.id, rotation: h.rotation, permeable: true, existing: true },
    );
  }
  function outdoorFixtures() {
    const s = sites;
    const fixtures = [
      ...cottages.map(door),
      ...cottages
        .filter((h) => h.lodge)
        .map((h) => site('lodge', 'lodge', 'Guest lodge', h.x, h.z, 4.8, 3.8, OUT, { rotation: h.rotation })),
      ...map.placements
        .filter((p) => modelByAsset.get(p.assetId) === 'parkBench')
        .map((p) =>
          site('bench/' + p.id, 'chair', p.name || 'Park bench', p.x, p.z, 1.8, 0.8, OUT, {
            rotation: p.rotation,
            existing: true,
            permeable: true,
          }),
        ),
      site('council', 'council', siteNames.council, s.council.x, s.council.z, 1.25, 0.65),
      site('ferry', 'ferry', siteNames.pier, s.pier.x, s.pier.z, 0.75, 0.65),
    ];
    // Find the width of the actual channel under the survey point. Expose a
    // marker on each side so the same tool also supports the return journey.
    const river = map.terrain?.features.find(
      (f) => f.kind === 'river' && containsFeature(f, s.crossing.x, s.crossing.z),
    );
    if (river) {
      const alongX = river.width < river.depth;
      for (const side of [-1, 1]) {
        const offset = side * ((alongX ? river.width : river.depth) / 2 + 0.8);
        fixtures.push(
          site(
            'bank/' + side,
            'bank',
            siteNames.crossing,
            alongX ? river.x + offset : s.crossing.x,
            alongX ? s.crossing.z : river.z + offset,
            0.3,
            0.3,
            OUT,
            { side, alongX, riverId: river.id, permeable: true },
          ),
        );
      }
    }
    for (const side of [-1, 1])
      fixtures.push(
        site('cliff/' + side, 'cliff', siteNames.cliff, s.cliff.x, s.cliff.z + side * 0.75, 0.3, 0.3, OUT, {
          side,
          permeable: true,
        }),
      );
    if (state.guest.status === 'hosted')
      fixtures.push(
        site('rowan', 'guest', 'Rowan • visiting', s.council.x + 1.35, s.council.z, 0.55, 0.5, OUT, {
          permeable: true,
        }),
      );
    return fixtures;
  }
  function localFixtures(location) {
    if (location === OUT) return outdoorFixtures();
    if (location === CAY)
      return [
        site('return', 'return', 'Homebound ferry', 0, 2.8, 1.4, 0.6, CAY),
        site('shells', 'shells', 'Tide pools', 2.6, -1.8, 1.15, 0.75, CAY),
        site(
          'camp',
          state.guest.status === 'camping' ? 'camp' : 'tent',
          'Rowan’s campsite',
          -2.2,
          -1.5,
          1.8,
          1.4,
          CAY,
        ),
      ];
    const id = location.slice(5);
    if (!location.startsWith('room:') || !cottages.some((p) => p.id === id)) return [];
    const props = { house: id };
    const room = [
      site(id + '/exit', 'exit', 'Cottage exit', 0, 3.45, 1.35, 0.35, location, props),
      site(id + '/cot', 'cot', 'Patchwork cot', -2.45, -1.9, 1.1, 2.05, location, props),
      site(id + '/wardrobe', 'wardrobe', 'Pattern cupboard', 2.45, -2.45, 1.35, 0.8, location, props),
      site(id + '/chest', 'chest', 'Cedar storage box', -2.5, 1.25, 1.1, 0.75, location, props),
    ];

    return room;
  }
  function fixtures(location) {
    if (!enabled) return [];
    if (!fixtureCache.has(location))
      fixtureCache.set(location, [
        ...localFixtures(location),
        ...state.objects.filter((f) => f.location === location),
      ]);
    return fixtureCache.get(location);
  }
  function obstacles(location) {
    return fixtures(location).filter((f) => !f.permeable);
  }
  function navigation(actor) {
    const location = locationOf(actor);
    if (location === OUT) return null;
    if (!navCache.has(location)) {
      const bounds = location === CAY ? { width: 10, depth: 8 } : roomSize(home(location.slice(5)).expanded);
      navCache.set(location, createNavigation({ ...bounds, placements: [] }, [], obstacles(location)));
    }
    return navCache.get(location);
  }
  function nav(a) {
    return navigation(a) || world.navigation(a);
  }
  function inReach(actor, f) {
    if (f.location !== locationOf(actor)) return false;
    if (edgeDistance(actor, box(f)) > 1.25) return false;
    // Earthworks are operated from the edge. Their centre can be open water
    // or an abrupt cliff, so verify the approach only to the near bank.
    const range = distance(actor, f);
    const edge =
      f.kind === 'tile' && range > 0
        ? {
            x: f.x + ((actor.x - f.x) * 0.61) / Math.max(Math.abs(actor.x - f.x), Math.abs(actor.z - f.z)),
            z: f.z + ((actor.z - f.z) * 0.61) / Math.max(Math.abs(actor.x - f.x), Math.abs(actor.z - f.z)),
          }
        : f;
    if (f.location === OUT && !nav(actor).terrainConnected(actor, edge)) return false;
    return true;
  }
  const has = (a, id) =>
    world.living.account(a).pockets.some((item) => item.definitionId === id && item.count > 0);
  function canPlace(a, f, exceptId) {
    // Test the fully rotated furnishing and a body-width corridor at its edge.
    const b = box(f);
    const navHere = nav(a);
    const possible = (x, z) => ({ x: f.x + x * b.cos + z * b.sin, z: f.z - x * b.sin + z * b.cos });
    const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => possible(i * b.hx, j * b.hz)));
    if (corners.some((p) => !navHere.clear(p, p))) {
      // While sliding a placed object, its own old box appears in the live nav.
      if (!exceptId) return false;
      const loc = locationOf(a);
      const localMap = loc === OUT ? map : { ...roomSize(home(loc.slice(5)).expanded), placements: [] };
      const without = createNavigation(
        localMap,
        project.assets,
        obstacles(loc).filter((p) => p.id !== exceptId),
      );
      if (corners.some((p) => !without.clear(p, p))) return false;
    }
    if (
      [world.player, ...world.residents].some(
        (other) => locationOf(other) === f.location && edgeDistance(other, b) < 0.34,
      )
    )
      return false;
    return clearOfFixtures(f, exceptId);
  }
  function clearOfFixtures(f, exceptId) {
    const reserved = [
      ...fixtures(f.location),
      ...world.living.targets({ location: f.location }).filter((t) => t.kind !== 'loose'),
    ];
    // Keep both ends of a paired doorway clear after the last occupant leaves.
    for (const door of fixtures(f.location)) {
      if (door.kind === 'exit') reserved.push({ x: 0, z: 2.45, width: 0.64, depth: 0.64 });
      if (door.kind === 'door') reserved.push({ ...pointFrom(door, 0.58), width: 0.64, depth: 0.64 });
    }
    if (f.location === OUT) {
      for (const placement of map.placements) {
        const dims = project.assets.find((asset) => asset.id === placement.assetId)?.footprint;
        if (dims) reserved.push({ ...placement, width: dims[0], depth: dims[1] });
      }
    }
    return !reserved.some(
      (other) => other.kind !== 'guest' && other.id !== exceptId && overlap(f, other, 0.24),
    );
  }
  function travel(a, location, point, rotation) {
    const probe = { ...a, location };
    const n = nav(probe);
    if (!n.clear(point, point)) return no('The landing is obstructed. Clear the doorway first.');
    Object.assign(a, point, { location, rotation, y: n.heightAt(point), moving: false });
    person(a).seat = null;
    revision++;
    return ok(
      location === OUT
        ? 'Back in ' + map.name
        : location === CAY
          ? 'Arrived at Shell Cay'
          : 'Entered the cottage',
    );
  }
  function buildFeature(f) {
    state.changes.push(f);
    map.terrain.features.push(structuredClone(f));
    changed();
  }
  function setStructure(a, kind) {
    if (!state.roles[a.id]) return no('Collect a builder permit at the residents’ desk.');
    if (!map.terrain) return no('This map has no editable terrain.');
    const p = pointFrom(a, 1.65);
    const f = site('tile/' + state.next, kind, kind, p.x, p.z, 1.15, 1.15);
    if (
      !canPlace(a, f) ||
      map.terrain.features.some(
        (s) => ['river', 'bridge', 'height', 'slope'].includes(s.kind) && containsFeature(s, p.x, p.z),
      )
    )
      return no('Find an empty, level piece of meadow.');
    const feature = {
      id: 'works-tile-' + state.next,
      name: kind === 'road' ? 'Stone path' : kind === 'river' ? 'Village pond' : 'Garden cliff',
      kind,
      x: p.x,
      z: p.z,
      width: 1.15,
      depth: 1.15,
    };
    if (kind === 'road') feature.surface = 'stone';
    if (kind === 'height') feature.rise = 0.85;
    f.kind = 'tile';
    f.name = feature.name;
    f.featureId = feature.id;
    f.terrainKind = kind;
    f.permeable = true;
    f.owner = a.id;
    state.objects.push(f);
    state.next++;
    buildFeature(feature);
    return ok(feature.name + ' complete');
  }
  const personalTarget = (a) => 'town/self/' + a.id;
  function actions(a) {
    if (!enabled) return [];
    const p = person(a),
      location = locationOf(a),
      own = personalTarget(a);
    const result = [];
    const add = (type, targetId, label, extra = {}) => result.push({ type, targetId, label, ...extra });
    if (p.seat) {
      add(p.seat.kind === 'cot' ? 'get-up' : 'stand', own, p.seat.kind === 'cot' ? 'Get up' : 'Stand up');
      return result;
    }
    for (const f of fixtures(location)) {
      if (!inReach(a, f)) continue;
      const give = (type, label, extra) => add(type, f.id, label, extra);
      switch (f.kind) {
        case 'door':
          give('enter', 'Enter ' + f.name);
          if (state.guest.status === 'hosted' && !home(state.entrances[f.house] || f.house).owner)
            give('recruit', 'Offer Rowan this cottage');
          if (state.guest.status === 'settled' && !home(state.entrances[f.house] || f.house).owner)
            give('relocate', 'Move Rowan here • 8 coins');
          break;
        case 'exit':
          give('exit', 'Go outdoors');
          if (!home(f.house).expanded) give('upgrade', 'Expand room • 15 coins');
          break;
        case 'blue-chair':
        case 'chair':
          give('sit', 'Sit on ' + f.name);
          break;
        case 'cot':
          give('lie-down', 'Rest on the cot');
          break;
        case 'wardrobe':
          give(
            'change-clothes',
            'Wear ' + (p.outfit === 'Everyday' ? 'the ferry scarf' : 'everyday clothes'),
          );
          give(
            'create-pattern',
            'Print ' + (p.pattern === 'Honeycomb' ? 'Sea glass' : 'Honeycomb') + ' swatch',
          );
          give('apply-pattern', 'Apply ' + p.pattern + ' to the room');
          break;
        case 'lamp':
          give('toggle', f.lit ? 'Turn lamp off' : 'Light the lamp');
          break;
        case 'chest':
          if (!home(f.house).owner || home(f.house).owner === a.id)
            result.push(...world.living.storageActions(a, f.id));
          break;
        case 'council':
          if (!p.starter) give('welcome-kit', 'Collect home kit and ferry ticket');
          if (!state.roles[a.id]) give('permit', 'Register as a volunteer builder');
          if (state.guest.status === 'invited') give('host', 'Welcome Rowan to town');
          if (p.goalDay !== world.day) give('accept-goal', 'Take today’s beach survey');
          else if (!p.paidDay || p.paidDay !== world.day)
            give(
              p.goalProgress ? 'claim-reward' : 'complete-goal',
              p.goalProgress ? 'Collect survey pay • 12 coins' : 'Submit a Shell Cay sample',
            );
          if ((world.day - 1) % 7 === 0 && p.eventDay !== world.day)
            give('participate', 'Shell Fair • exchange a shell for a token');
          break;
        case 'ferry':
          give('depart', 'Sail to Shell Cay • 1 ticket');
          break;
        case 'return':
          give('arrive', 'Sail home');
          break;
        case 'shells':
          give('beachcomb', 'Gather a tidepool shell');
          break;
        case 'camp':
          give('invite-visitor', 'Invite Rowan to town');
          break;
        case 'guest':
          give('visit', 'Visit with Rowan');
          break;
        case 'cliff':
          give('climb', f.side === 1 ? 'Climb the terrace' : 'Descend the terrace');
          break;
        case 'bank':
          give('vault', 'Vault across the river');
          if (state.works.stage === 'survey') give('propose', 'Propose a timber footbridge');
          if (state.works.stage === 'funding')
            give('fund', 'Contribute up to 5 coins • ' + state.works.funds + '/10');
          if (state.works.stage === 'ready') give('build', 'Build the footbridge');
          break;
      }
      if (f.owner === a.id && furniture[f.kind]) {
        give('rotate', 'Turn ' + f.name);
        give('push', 'Push ' + f.name);
        give('pull', 'Pull ' + f.name);
        give('remove', 'Pack ' + f.name);
      }
      if (f.kind === 'tile' && f.owner === a.id) give('remove-path', 'Restore meadow');
    }
    for (const gait of ['walk', 'run', 'sneak'])
      if (p.gait !== gait) add('pace', own, 'Move at a ' + gait, { gait });
    if (location !== CAY) {
      for (const id of Object.keys(furniture)) {
        const item = id === 'fence' ? 'fence-kit' : id;
        if (has(a, item) && (location === OUT || id !== 'fence'))
          add('place', own, 'Place ' + furniture[id].name, { item });
      }
    }
    if (state.roles[a.id] && location === OUT && map.terrain) {
      add('lay-path', own, 'Lay stone path');
      add('shape-water', own, 'Dig a pond');
      add('shape-cliff', own, 'Raise a cliff');
    }
    return result;
  }

  function transfer(a, amounts, mutate, message) {
    const result = world.living.trade(a, amounts);
    if (!result.ok) return result;
    mutate();
    return ok(message);
  }
  function request(a, action) {
    if (typeof action?.targetId !== 'string' || !action.targetId.startsWith('town/')) return null;
    const { type, targetId } = action;
    const location = locationOf(a),
      p = person(a);
    const offered = actions(a).some(
      (choice) =>
        choice.type === type &&
        choice.targetId === targetId &&
        choice.item === action.item &&
        choice.gait === action.gait,
    );
    if (['store', 'retrieve'].includes(type)) {
      const chest = fixtures(location).find((row) => row.id === targetId && row.kind === 'chest');
      if (!chest || !inReach(a, chest)) return no('Stand beside the storage box.');
      if (home(chest.house).owner && home(chest.house).owner !== a.id)
        return no('This storage belongs to another resident.');
      const result = world.living.storageRequest(a, action);
      if (result.ok && type === 'store') home(chest.house).owner ||= a.id;
      return result;
    }
    if (!offered) return no('Move closer and check the object, its owner and your supplies.');
    const f = fixtures(location).find((row) => row.id === targetId);
    const townDay = world.day;
    switch (type) {
      case 'pace':
        p.gait = action.gait;
        return ok('Movement: ' + p.gait);
      case 'stand':
      case 'get-up':
        p.seat = null;
        return ok('On your feet');
      case 'sit':
      case 'lie-down':
        if (Object.values(state.people).some((v) => v.seat?.id === f.id)) return no('This spot is occupied.');
        p.seat = { id: f.id, kind: f.kind };
        a.rotation = f.rotation;
        a.moving = false;
        return ok(type === 'sit' ? 'Seated' : 'Resting');
      case 'enter': {
        const houseId = state.entrances[f.house] || f.house;
        const result = travel(a, roomId(houseId), { x: 0, z: 2.45 }, 180);
        if (result.ok) state.returns[a.id] = { door: f.id };
        return result;
      }
      case 'exit': {
        const entry = fixtures(OUT).find(
          (t) => t.kind === 'door' && (state.entrances[t.house] || t.house) === f.house,
        );
        if (!entry) return no('The paired door is missing.');
        return travel(a, OUT, pointFrom(entry, 0.58), entry.rotation);
      }
      case 'upgrade':
        if (home(f.house).owner && home(f.house).owner !== a.id)
          return no('Only the owner can expand this home.');
        return transfer(
          a,
          { coins: -15 },
          () => {
            Object.assign(home(f.house), { owner: a.id, expanded: true });
            changed();
          },
          'Room expanded to twelve metres',
        );
      case 'change-clothes':
        p.outfit = p.outfit === 'Everyday' ? 'Ferry scarf' : 'Everyday';
        revision++;
        return ok('Wearing ' + p.outfit);
      case 'create-pattern':
        p.pattern = p.pattern === 'Honeycomb' ? 'Sea glass' : 'Honeycomb';
        return ok('Printed ' + p.pattern + ' swatch');
      case 'apply-pattern':
        if (home(f.house).owner && home(f.house).owner !== a.id) return no('Only the owner may redecorate.');
        Object.assign(home(f.house), { finish: p.pattern, owner: a.id });
        changed();
        return ok(p.pattern + ' wall and rug installed');
      case 'welcome-kit':
        return transfer(
          a,
          { give: { lamp: 1, chair: 1, ticket: 1 } },
          () => {
            p.starter = true;
          },
          'Home kit received • lamp, chair and one ferry ticket',
        );
      case 'permit':
        state.roles[a.id] = 'builder';
        return ok('Volunteer builder permit issued');
      case 'place': {
        const kind = action.item === 'fence-kit' ? 'fence' : action.item,
          def = furniture[kind];
        const pos = pointFrom(a, 1.65);
        const obj = site(
          'object/' + state.next,
          kind,
          def.name,
          pos.x,
          pos.z,
          def.width,
          def.depth,
          location,
          { owner: a.id, rotation: Math.round(a.rotation / 90) * 90, lit: false },
        );
        if (
          location.startsWith('room:') &&
          home(location.slice(5)).owner &&
          home(location.slice(5)).owner !== a.id
        )
          return no('Only the owner can furnish this home.');
        if (!canPlace(a, obj)) return no('Leave a clear footprint in front of you.');
        return transfer(
          a,
          { take: { [action.item]: 1 } },
          () => {
            state.next++;
            state.objects.push(obj);
            if (location.startsWith('room:')) home(location.slice(5)).owner = a.id;
            changed();
          },
          'Placed ' + obj.name,
        );
      }
      case 'remove':
      case 'push':
      case 'pull':
      case 'rotate': {
        if (Object.values(state.people).some((v) => v.seat?.id === f.id))
          return no('Someone is using this furniture.');
        if (type === 'remove')
          return transfer(
            a,
            { give: { [f.kind === 'fence' ? 'fence-kit' : f.kind]: 1 } },
            () => {
              state.objects = state.objects.filter((o) => o !== f);
              changed();
            },
            'Packed ' + f.name,
          );
        const update = type === 'rotate' ? { rotation: (f.rotation + 90) % 360 } : {};
        if (type !== 'rotate') {
          const range = distance(a, f),
            scale = (type === 'push' ? 0.45 : -0.45) / Math.max(0.01, range);
          update.x = f.x + (f.x - a.x) * scale;
          update.z = f.z + (f.z - a.z) * scale;
        }
        if (!canPlace(a, { ...f, ...update }, f.id)) return no('Leave room for the furniture to move.');
        Object.assign(f, update);
        changed();
        return ok('Moved ' + f.name);
      }
      case 'toggle':
        f.lit = !f.lit;
        revision++;
        return ok(f.lit ? 'Lamp on' : 'Lamp off');
      case 'lay-path':
        return setStructure(a, 'road');
      case 'shape-water':
        return setStructure(a, 'river');
      case 'shape-cliff':
        return setStructure(a, 'height');
      case 'remove-path':
        if (
          [world.player, ...world.residents].some(
            (other) => locationOf(other) === OUT && edgeDistance(other, box(f)) < 0.34,
          )
        )
          return no('Clear the site before restoring the meadow.');
        state.changes = state.changes.filter((s) => s.id !== f.featureId);
        map.terrain.features = map.terrain.features.filter((s) => s.id !== f.featureId);
        state.objects = state.objects.filter((o) => o !== f);
        changed();
        return ok('Meadow restored');
      case 'climb':
      case 'vault': {
        const id = type === 'climb' ? 'ladder' : 'pole';
        const tool = world.living.equipped(a);
        if (tool?.definitionId !== id || tool.durability === 0) return no('Equip a working ' + id + '.');
        const other = fixtures(OUT).find((s) => s.kind === f.kind && s.side === -f.side);
        const n = nav(a);
        if (!other || !n.clear(other, other)) return no('The landing is blocked.');
        if (type === 'climb' && Math.abs(n.heightAt(f) - n.heightAt(other)) < 0.5)
          return no('This trail needs a terrace edge.');
        p.traversal = { type, started: world.time, from: { x: a.x, y: a.y, z: a.z } };
        Object.assign(a, {
          x: other.x,
          z: other.z,
          y: n.heightAt(other),
          moving: false,
          rotation: (Math.atan2(other.x - f.x, other.z - f.z) * 180) / Math.PI,
        });

        world.living.wear?.(a);
        return ok(type === 'climb' ? 'Reached the other ledge' : 'Reached the opposite bank');
      }
      case 'propose':
        state.works.stage = 'funding';
        changed();
        return ok('Footbridge proposed • 10 coins needed');
      case 'fund': {
        const amount = Math.min(5, 10 - state.works.funds, world.living.account(a).balance);
        if (!(amount > 0)) return no('Bring coins to contribute.');
        return transfer(
          a,
          { coins: -amount },
          () => {
            state.works.funds += amount;
            state.works.contributions[a.id] = (state.works.contributions[a.id] || 0) + amount;
            if (state.works.funds === 10) state.works.stage = 'ready';
            changed();
          },
          'Contributed ' + amount + ' coins',
        );
      }
      case 'build': {
        if (!state.roles[a.id]) return no('Collect a builder permit at the residents’ desk.');
        const deck = crossingDeck(map, sites.crossing);
        if (!deck) return no('Survey the river again.');
        state.works.stage = 'open';
        state.works.builder = a.id;
        buildFeature(deck);
        return ok('Community footbridge open');
      }
      case 'depart': {
        const n = navigation({ ...a, location: CAY }),
          dock = { x: 0, z: 1.8 };
        if (!n.clear(dock, dock)) return no('The dock is blocked.');
        return transfer(
          a,
          { take: { ticket: 1 } },
          () => {
            travel(a, CAY, dock, 180);
          },
          'Arrived at Shell Cay',
        );
      }
      case 'arrive': {
        const ferry = fixtures(OUT).find((f) => f.kind === 'ferry');
        for (const rotation of [90, 270, 0, 180]) {
          const result = travel(a, OUT, pointFrom({ ...ferry, rotation }, 1.4), rotation);
          if (result.ok) return result;
        }
        return no('Clear a landing beside the ferry.');
      }
      case 'beachcomb':
        if (p.shellDay === townDay) return no('The tide brings fresh shells tomorrow.');
        return transfer(
          a,
          { give: { shell: 2 } },
          () => {
            p.shellDay = townDay;
            p.shells += 2;
          },
          'Found two tidepool shells',
        );
      case 'invite-visitor':
        state.guest.status = 'invited';
        changed();
        return ok('Rowan will meet you at the residents’ desk');
      case 'host':
        state.guest.status = 'hosted';
        changed();
        return ok('Rowan is visiting • offer a vacant cottage');
      case 'recruit': {
        const character =
          project.characters?.find((c) => c.controllerId === 'gardening') || project.characters?.[0];
        if (!character) return no('This project needs a resident character.');
        const id = state.entrances[f.house] || f.house;
        let guestId = 'rowan-visitor';
        for (let suffix = 2; world.actor(guestId); suffix++) guestId = 'rowan-visitor-' + suffix;
        const resident = world.settleResident?.({
          id: guestId,
          visualId: 'rowan',
          characterId: character.id,
          name: 'Rowan',
          x: 1.3,
          z: 0.5,
          rotation: 180,
          location: roomId(id),
        });
        if (!resident) return no('The housing register could not add Rowan.');
        state.guest = { status: 'settled', home: id, residentId: guestId };
        home(id).owner = guestId;
        changed();
        return ok('Rowan moved into ' + f.name);
      }
      case 'relocate': {
        if (!state.roles[a.id]) return no('Collect a builder permit first.');
        const id = state.guest.home;
        const previous = cottages.find((h) => (state.entrances[h.id] || h.id) === id);
        if (!previous || previous.id === f.house) return no('Choose a different vacant home.');
        return transfer(
          a,
          { coins: -8 },
          () => {
            state.entrances[previous.id] = state.entrances[f.house] || f.house;
            state.entrances[f.house] = id;
            changed();
          },
          'Rowan’s household moved here, with its furnishings',
        );
      }
      case 'visit':
        return ok('Rowan: I saved a place for you at the next Shell Fair.');
      case 'accept-goal':
        p.goalDay = townDay;
        p.goalProgress = false;
        return ok('Beach survey accepted • bring a tidepool shell');
      case 'complete-goal':
        return transfer(
          a,
          { take: { shell: 1 } },
          () => {
            p.goalProgress = true;
          },
          'Shell sample registered • collect survey pay',
        );
      case 'claim-reward':
        return transfer(
          a,
          { coins: 12 },
          () => {
            p.paidDay = townDay;
          },
          'Beach survey complete • 12 coins',
        );
      case 'participate':
        return transfer(
          a,
          { take: { shell: 1 }, give: { 'festival-token': 1 } },
          () => {
            p.eventDay = townDay;
          },
          'Shell Fair • a scallop token for your pocket',
        );
      default:
        return no('Unknown town action.');
    }
  }

  return {
    actions,
    request,
    obstacles,
    navigation,
    targets: (a) => fixtures(locationOf(a)),
    speed: (a) => ({ walk: 1, run: 1.65, sneak: 0.45 })[state.people[a.id]?.gait] || 1,
    blocked: (a) => !!state.people[a.id]?.seat,
    appearance: (a) => state.people[a.id] || {},
    get revision() {
      return revision;
    },
    get state() {
      return state;
    },
    snapshot: () => structuredClone(state),
    restore(saved, savedTerrain) {
      if (!saved) return;
      const base = project.maps.find((m) => m.id === map.id);
      validateTownSnapshot(saved, world, base, cottages, savedTerrain);
      const prior = state,
        terrain = map.terrain?.features;
      state = structuredClone(saved);
      try {
        if (map.terrain)
          map.terrain.features = [
            ...structuredClone(base.terrain.features),
            ...structuredClone(state.changes),
          ];
        changed();
        for (const f of state.objects)
          if (!clearOfFixtures(f, f.id))
            throw Error('Invalid town snapshot (obstructed furnishing or arrival)');
        validateTownOccupancy(world, nav, fixtures, inReach, state.people, enabled);
      } catch (error) {
        state = prior;
        if (map.terrain) map.terrain.features = terrain;
        changed();
        throw error;
      }
    },
  };
}
