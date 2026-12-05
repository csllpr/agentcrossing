import { dialogueLines } from '../content/dialogue.js';
import { createLiving } from './living.js';
import { createTown } from './town.js';
import { createCustomization } from './customization.js';
import { validateSnapshot } from './world-snapshot.js';
import { createDayClock, DAY_MINUTES } from './day-clock.js';
import { BODY_RADIUS, createNavigation, distance, heading, TALK_RANGE, WATER_RANGE } from './spatial.js';

const WALK_SPEED = 0.56;
const PLAYER_SPEED = 3.15;
const WATER_SECONDS = 2.3;
const success = (reason) => ({ ok: true, reason });
const reject = (reason) => ({ ok: false, reason });

export function createWorld(project, mapId, startId) {
  const source = project.maps.find((m) => m.id === mapId);
  if (!source) throw new Error('Unknown map ' + mapId);
  const map = structuredClone(source);
  let nav = createNavigation(map, project.assets);
  if (startId != null) {
    const start = map.testStarts?.find((s) => s.id === startId);
    if (!start) throw new Error('Unknown test start on ' + map.name + ': ' + startId);
    if (!nav.clear(start, start))
      throw new Error(start.name + ' is blocked. Move the test start in Backstage.');
    Object.assign(map.player, { x: start.x, z: start.z, rotation: start.rotation });
  }

  function actorState(record) {
    return {
      ...record,
      y: nav.heightAt(record),
      location: 'outdoors',
      mode: 'idle',
      progress: 0,
      lastOutcome: null,
    };
  }
  const residents = map.spawns.map((spawn) => {
    const assignment =
      spawn.assignment ?? (spawn.targetId ? { type: 'water', targetId: spawn.targetId } : null);
    return { ...actorState(spawn), assignment, targetId: assignment?.targetId, opportunity: null };
  });
  const residentListeners = new Set();
  const player = { ...actorState(map.player), id: 'player', moving: false };
  const actors = [player, ...residents];
  const activity = new Map(actors.map((r) => [r.id, { path: [], retry: false }]));
  const listeners = new Set();
  let token = 0;
  let active = false;
  let restored = false;
  let calendarMinute = null;
  let conversation = null;
  let exchange = null;
  const world = {
    map,
    placements: map.placements,
    residents,
    player,
    get resident() {
      return residents[0] ?? null;
    },
    actor: (id) => actors.find((r) => r.id === id),
    time: 0,
    day: 1,
    trace: [],
    get opportunity() {
      return world.resident?.opportunity ?? null;
    },
    get lastOutcome() {
      return world.resident?.lastOutcome ?? null;
    },
    get conversationResident() {
      return conversation;
    },
    get dialogue() {
      if (!exchange) return null;
      return {
        speakerId: conversation.id,
        initiatorId: exchange.initiatorId,
        index: exchange.index,
        text: exchange.lines[exchange.index],
        count: exchange.lines.length,
      };
    },
    advanceDialogue,
    talkCandidate,
    record,
    propose,
    step,
    canTalk,
    talk,
    dismiss,
    targetDistance,
    actions,
    request,
    inviteAction,
    distanceTo,
    navigation,
    targets,
    refreshNavigation,
    approach,
    snapshot,
    restore,
    settleResident,
    onResident(fn) {
      residentListeners.add(fn);
      return () => residentListeners.delete(fn);
    },
    onOpportunity(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    start() {
      if (active) return;
      active = true;
      for (const r of residents) {
        const state = activity.get(r.id);
        if (state.resumeDecision || !restored || r.mode === 'idle' || r.mode === 'talking')
          trigger(r, state.resumeDecision || (restored ? 'restore' : 'spawn'));
        delete state.resumeDecision;
      }
    },
  };
  world.clock = createDayClock(() => world.time);
  world.living = createLiving(world, project);
  world.town = createTown(world, project);
  world.customization = createCustomization(world, project, source);
  refreshNavigation();

  function settleResident(spawn) {
    if (!spawn?.id || world.actor(spawn.id)) throw new Error('Resident needs a new ID');
    if (!project.characters?.some((c) => c.id === spawn.characterId))
      throw new Error('Unknown resident character');
    if (![spawn.x, spawn.z, spawn.rotation].every(Number.isFinite))
      throw new Error('Invalid resident arrival');
    const r = {
      ...actorState(spawn),
      location: spawn.location ?? 'outdoors',
      settled: true,
      opportunity: null,
    };
    r.y = navigation(r).heightAt(r);
    residents.push(r);
    actors.push(r);
    activity.set(r.id, { path: [], retry: false });
    world.living?.addActor(r);
    for (const fn of residentListeners) fn(r);
    if (active) trigger(r, 'spawn');
    return r;
  }
  function providers() {
    return [world.customization, world.living, world.town].filter(Boolean);
  }
  function navigation(actor) {
    return world.town?.navigation(actor) ?? nav;
  }
  function refreshNavigation() {
    const obstacles = providers().flatMap((p) => p.obstacles?.('outdoors') ?? []);
    nav = createNavigation(map, project.assets, obstacles);
  }
  function targets(actor) {
    return [
      ...(actor.location === 'outdoors' ? world.placements : []),
      ...providers().flatMap((p) => p.targets?.(actor) ?? []),
    ];
  }
  function targetBox(actor, targetId) {
    const known = navigation(actor).getBox?.(targetId);
    if (known) return known;
    const item = targets(actor).find((t) => t.id === targetId);
    if (!item) return null;
    if (item.placementId) return navigation(actor).getBox(item.placementId);
    const radians = ((item.rotation ?? 0) * Math.PI) / 180;
    return {
      ...item,
      hx: (item.width ?? 0) / 2,
      hz: (item.depth ?? 0) / 2,
      sin: Math.sin(radians),
      cos: Math.cos(radians),
    };
  }
  function distanceTo(actor, targetId) {
    const box = targetBox(actor, targetId);
    return box ? navigation(actor).targetDistance(actor, box) : Infinity;
  }
  function targetDistance(id = world.resident?.id) {
    const r = world.actor(id);
    return r ? distanceTo(r, r.targetId) : Infinity;
  }
  function record(kind, data) {
    world.trace.push({ time: Number(world.time.toFixed(3)), kind, ...structuredClone(data) });
    if (world.trace.length > 256) world.trace.shift();
  }
  function trigger(r, reason) {
    activity.get(r.id).retry = false;
    const opportunity = { token: ++token, reason, residentId: r.id };
    r.opportunity = opportunity;
    record('trigger', opportunity);
    for (const fn of listeners) fn(opportunity, r);
  }
  function outcome(r, status, reason, action) {
    r.lastOutcome = { status, reason, action };
    record('outcome', { actorId: r.id, ...(r !== player && { residentId: r.id }), ...r.lastOutcome });
  }
  function withinSpeakingRange(actor) {
    if (actor.location !== player.location) return false;
    // The shore can separate swimmers from their conversation partners without
    // blocking speech. The saved entry point must be on the same bank.
    const swimmer = [actor, player].find((a) => world.living.account(a)?.swimming);
    if (swimmer) {
      const other = swimmer === player ? actor : player;
      const shore = world.living.account(swimmer).shore;
      return shore && distance(actor, player) <= 2.8 && navigation(other).terrainConnected(other, shore);
    }
    return (
      Math.hypot(distance(actor, player), actor.y - player.y) <= TALK_RANGE &&
      navigation(actor).terrainConnected(actor, player)
    );
  }
  function talkCandidate(id) {
    if (conversation) return null;
    let closest = null,
      limit = Infinity;
    for (const r of residents) {
      if ((id !== undefined && r.id !== id) || r.location !== player.location) continue;
      const range = Math.hypot(distance(r, player), r.y - player.y);
      if (range <= limit && withinSpeakingRange(r)) {
        closest = r;
        limit = range;
      }
    }
    return closest;
  }
  function canTalk(id) {
    return talkCandidate(id) !== null;
  }
  function stop(r, reason) {
    if (['walking', 'watering'].includes(r.mode)) outcome(r, 'interrupted', reason, r.mode);
    activity.get(r.id).path = [];
    r.mode = 'idle';
    r.progress = 0;
    delete r.actionTarget;
    delete r.activeTool;
  }
  function greeting(r, initiatorId) {
    const character = project.characters?.find((c) => c.id === r.characterId);
    const bed = world.placements.find((p) => p.id === r.targetId);
    return { initiatorId, index: 0, lines: dialogueLines(character, r, bed) };
  }
  function talk(id, initiatorId = player.id) {
    const r = talkCandidate(id);
    if (!r) return false;
    conversation = r;
    exchange = greeting(r, initiatorId);
    stop(
      r,
      initiatorId === player.id ? 'Player spoke within interaction range' : 'Stopped to greet the player',
    );
    stop(player, 'Started a conversation');
    player.moving = false;
    r.mode = 'talking';
    r.rotation = heading(r, player);
    player.rotation = heading(player, r);
    trigger(r, 'interruption');
    return true;
  }
  function advanceDialogue() {
    if (!exchange) return false;
    if (exchange.index + 1 >= exchange.lines.length) return dismiss();
    exchange.index++;
    record('dialogue', { residentId: conversation.id, index: exchange.index });
    return true;
  }
  function dismiss() {
    if (!conversation) return false;
    const r = conversation;
    conversation = null;
    exchange = null;
    r.mode = 'idle';
    outcome(r, 'completed', 'Player dismissed the conversation', 'talk');
    trigger(r, 'dismissal');
    return true;
  }
  function approach(actor, targetId) {
    const box = targetBox(actor, targetId);
    if (!box) return reject('No reachable edge of target');
    // Keep independent bodies and their final waypoints clear. When two actors
    // head for the same counter, offer the second an adjacent speaking spot.
    const occupied = [],
      companions = [];
    const local = navigation(actor);
    for (const other of actors) {
      if (other === actor || other.location !== actor.location) continue;
      occupied.push(other);
      const end = other.mode === 'walking' && activity.get(other.id).path.at(-1);
      if (end) occupied.push(end);
      if (end && other.actionTarget === targetId) companions.push(end);
      else if (!end && local.targetDistance(other, box) <= WATER_RANGE) companions.push(other);
    }
    const free = (point) => occupied.every((p) => distance(point, p) >= BODY_RADIUS * 2);
    const together = (point) =>
      free(point) &&
      companions.some((p) => distance(point, p) <= TALK_RANGE && local.terrainConnected(point, p));
    const path =
      (companions.length && local.route(actor, box, together, companions)) || local.route(actor, box, free);
    if (!path?.length) return reject('No reachable edge of target');
    activity.get(actor.id).path = path;
    actor.actionTarget = targetId;
    actor.mode = 'walking';
    return success('Walking to ' + targetId);
  }
  function equipped(actor) {
    return world.living.equipped(actor);
  }
  function water(actor, action) {
    const bed = world.placements.find((p) => p.id === action.targetId && p.assetId === 'flower-bed');
    if (!bed) return reject('Invalid flower target');
    if (bed.wet) return reject('Bed already watered');
    if (actor.location !== 'outdoors' || distanceTo(actor, bed.id) > WATER_RANGE)
      return reject('Flower bed outside watering range');
    const tool = equipped(actor);
    if (tool?.durability === 0) return reject('The watering can broke. Equip a working can');
    if (!world.living.uses(actor, 'water', 'watering-can') || (action.itemId && action.itemId !== tool.id))
      return reject('Equip an owned watering can');
    if (actors.some((r) => r.mode === 'watering' && r.actionTarget === bed.id))
      return reject('Another resident or player is watering this bed');
    actor.actionTarget = bed.id;
    actor.activeTool = tool.id;
    actor.rotation = heading(actor, bed);
    actor.progress = 0;
    actor.mode = 'watering';
    return success('Watering the flowers');
  }
  function actions(id) {
    const actor = world.actor(id);
    if (!actor) return [];
    if (actor.mode === 'watering' || actor.mode === 'walking')
      return [{ type: 'cancel', label: 'Stop ' + actor.mode }];
    if (world.town.blocked(actor)) return world.town.actions(actor);
    if (conversation && (actor === player || actor === conversation)) {
      const other = actor === player ? conversation : player;
      return world.living.actions(actor).filter((a) => a.targetId === 'life:person-' + other.id);
    }
    const result = [];
    const candidate = actor === player ? talkCandidate() : talkCandidate(actor.id);
    if (candidate)
      result.push({
        type: 'talk',
        targetId: actor === player ? candidate.id : player.id,
        label: 'Start a conversation',
      });
    if (actor.location === 'outdoors' && world.living.uses(actor, 'water', 'watering-can')) {
      for (const p of world.placements) {
        if (p.assetId === 'flower-bed' && !p.wet && distanceTo(actor, p.id) <= WATER_RANGE)
          result.push({ type: 'water', targetId: p.id, itemId: equipped(actor).id, label: 'Water flowers' });
      }
    }
    return result.concat(...providers().map((provider) => provider.actions(actor)));
  }
  function execute(actor, action) {
    const type = action?.type;
    if (!type) return reject('Choose an action');
    if (type === 'cancel') {
      if (!['walking', 'watering'].includes(actor.mode)) return reject('No active task');
      stop(actor, 'Stopped the activity');
      return success('Activity stopped');
    }
    if (actor.mode === 'watering' || actor.mode === 'walking')
      return reject('Finish or stop the current activity');
    if (type === 'listen') return actor.mode === 'talking' ? success('Listening') : reject('No conversation');
    if (type === 'talk')
      return talk(actor === player ? action.targetId : actor.id, actor.id)
        ? success('Conversation started')
        : reject('Come closer to talk');
    if (type === 'wait') {
      if (actor.mode === 'talking') return reject('In conversation');
      actor.mode = 'waiting';
      return success('Waiting');
    }
    if (world.town.blocked(actor) && !['stand', 'get-up'].includes(type)) return reject('Stand up first');
    if (conversation && (actor === player || actor === conversation)) {
      const other = actor === player ? conversation : player;
      if (action.targetId !== 'life:person-' + other.id) return reject('Finish the conversation first');
    }
    if (type === 'walk') {
      if (world.living.account(actor).swimming) return reject('Surface at the bank before walking');
      return approach(actor, action.targetId);
    }
    if (
      type === 'water' &&
      world.placements.some((p) => p.id === action.targetId && p.assetId === 'flower-bed')
    )
      return water(actor, action);
    for (const provider of providers()) {
      const result = provider.request(actor, action);
      if (result) return result;
    }
    return type === 'water' ? reject('Invalid flower target') : reject('Unknown action');
  }
  function request(id, action) {
    const actor = world.actor(id);
    if (!actor) return reject('Unknown actor');
    const result = execute(actor, action);
    const pending = ['walk', 'water'].includes(action?.type) && ['walking', 'watering'].includes(actor.mode);
    outcome(
      actor,
      result.ok ? (pending ? 'accepted' : 'completed') : 'rejected',
      result.reason,
      action?.type,
    );
    return result;
  }
  function inviteAction(id, action) {
    const actor = residents.find((r) => r.id === id);
    if (!actor || !withinSpeakingRange(actor)) return reject('Come closer to the resident');
    const localWalk = action?.type === 'walk' && targets(actor).some((t) => t.id === action.targetId);
    if (
      !localWalk &&
      (!action || !actions(id).some((a) => a.type === action.type && a.targetId === action.targetId))
    )
      return reject('That activity is unavailable here');
    actor.invitation = structuredClone(action);
    trigger(actor, 'invitation');
    return actor.opportunity || !actor.lastOutcome
      ? success('Invited the resident')
      : { ok: actor.lastOutcome.status !== 'rejected', reason: actor.lastOutcome.reason };
  }
  function propose(opportunityToken, action, residentId) {
    const r =
      residentId === undefined
        ? residents.find((a) => a.opportunity?.token === opportunityToken)
        : world.actor(residentId);
    if (!r?.opportunity || r.opportunity.token !== opportunityToken) {
      record('stale', {
        residentId: residentId ?? r?.id,
        token: opportunityToken,
        action,
        reason: 'Opportunity has changed',
      });
      return false;
    }
    r.opportunity = null;
    delete r.invitation;
    const result = request(r.id, action);
    if (!result.ok) activity.get(r.id).retry = true;
    else if (r.mode === 'idle') r.mode = 'waiting';
    return result.ok;
  }
  function movePlayer(dt, input) {
    player.moving = false;
    if (conversation || world.town.blocked(player)) return;
    if (world.living.swimMove(player, dt, input)) return;
    const len = Math.hypot(input.x, input.z);
    if (!Number.isFinite(len) || len === 0) return;
    if (player.mode === 'watering' || player.mode === 'walking') stop(player, 'Moved away');
    const scale = (dt * PLAYER_SPEED * (world.town?.speed(player) ?? 1)) / Math.max(1, len);
    const next = { x: player.x + input.x * scale, z: player.z + input.z * scale };
    const local = navigation(player);
    const end = [next, { x: next.x, z: player.z }, { x: player.x, z: next.z }].find(
      (p) => distance(player, p) > 0 && local.clear(player, p),
    );
    if (end) {
      player.rotation = heading(player, end);
      Object.assign(player, end, { y: local.heightAt(end), moving: true });
    }
  }
  function advance(r, dt) {
    if (r.mode === 'walking') {
      const { path } = activity.get(r.id);
      const point = path[0];
      if (r === player) r.moving = true;
      const remaining = distance(r, point);
      const speed = (r === player ? PLAYER_SPEED : WALK_SPEED) * (world.town?.speed(r) ?? 1);
      const ratio = remaining > 0 ? Math.min(1, (speed * dt) / remaining) : 1;
      const next = { x: r.x + (point.x - r.x) * ratio, z: r.z + (point.z - r.z) * ratio };
      const local = navigation(r);
      // A new fence or demolition can invalidate a path between two ticks.
      if (!local.clear(r, next)) {
        if (!approach(r, r.actionTarget).ok) {
          stop(r, 'The route is blocked');
          if (r !== player) trigger(r, 'blocked');
        }
        return;
      }
      r.rotation = heading(r, point);
      Object.assign(r, next, { y: local.heightAt(next) });
      if (ratio === 1) path.shift();
      if (!path.length) {
        const target = targetBox(r, r.actionTarget);
        if (target) r.rotation = heading(r, target);
        r.mode = 'idle';
        delete r.actionTarget;
        outcome(r, 'completed', 'Reached the destination', 'walk');
        if (r !== player) trigger(r, 'arrival');
      }
    } else if (r.mode === 'watering') {
      r.progress = Math.min(1, r.progress + dt / WATER_SECONDS);
      if (r.progress >= 1) {
        const bed = world.placements.find((p) => p.id === r.actionTarget);
        if (
          !bed ||
          bed.wet ||
          distanceTo(r, bed.id) > WATER_RANGE ||
          equipped(r)?.id !== r.activeTool ||
          !world.living.uses(r, 'water', 'watering-can')
        ) {
          stop(r, 'Watering conditions changed');
        } else {
          bed.wet = true;
          const wearMessage = world.living?.wear(r) ?? '';
          r.mode = 'idle';
          delete r.actionTarget;
          delete r.activeTool;
          outcome(r, 'completed', 'Flowers watered' + wearMessage, 'water');
        }
        if (r !== player) trigger(r, 'completion');
      }
    }
  }
  function step(seconds, input = { x: 0, z: 0 }) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    calendarMinute ??= world.clock.minutes;
    for (let remaining = seconds; remaining > 1e-9; remaining -= 1 / 30) {
      const dt = Math.min(remaining, 1 / 30);
      world.time += dt;
      calendarMinute += (dt * world.clock.scale) / 60;
      const days = Math.floor(calendarMinute / DAY_MINUTES);
      world.day += days;
      if (days) {
        for (const bed of world.placements) if (bed.assetId === 'flower-bed') bed.wet = false;
        for (const r of residents)
          if (r.mode === 'waiting' && r.assignment?.type === 'water') trigger(r, 'morning');
      }
      calendarMinute %= DAY_MINUTES;
      for (const r of residents) {
        if (activity.get(r.id).retry) trigger(r, 'rejection');
        if (
          active &&
          !conversation &&
          r.mode === 'waiting' &&
          r.lastGreetingDay !== world.day &&
          (!r.assignment || world.placements.some((p) => p.id === r.targetId && p.wet)) &&
          withinSpeakingRange(r)
        ) {
          r.lastGreetingDay = world.day;
          trigger(r, 'neighbour-nearby');
        }
      }
      movePlayer(dt, input);
      for (const actor of actors) advance(actor, dt);
      for (const provider of providers()) provider.step?.(dt);
    }
  }

  function snapshot() {
    const saveActor = ({ opportunity, ...state }) => {
      const pendingDecision = opportunity?.reason || (activity.get(state.id).retry ? 'rejection' : null);
      return structuredClone(pendingDecision ? { ...state, pendingDecision } : state);
    };
    return {
      version: 2,
      mapId,
      time: world.time,
      day: world.day,
      calendarMinute: calendarMinute ?? world.clock.minutes,
      clock: { minutes: world.clock.minutes, scale: world.clock.scale },
      sequence: token,
      player: saveActor(player),
      residents: residents.map(saveActor),
      conversationId: conversation?.id ?? null,
      exchange: structuredClone(exchange),
      placements: structuredClone(world.placements),
      terrain: structuredClone(map.terrain ?? null),
      living: world.living?.snapshot(),
      town: world.town?.snapshot(),
    };
  }
  function restore(data) {
    if (active || restored) throw new Error('Restore requires a fresh world');
    validateSnapshot(data, world, project);
    world.time = data.time;
    world.day = data.day ?? 1;
    calendarMinute = data.calendarMinute ?? data.clock.minutes;
    world.clock.setTime(data.clock.minutes);
    world.clock.setScale(data.clock.scale);
    for (const spawn of data.residents.filter((s) => s.settled)) settleResident(spawn);
    world.placements.splice(0, world.placements.length, ...structuredClone(data.placements));
    if (data.terrain) map.terrain = structuredClone(data.terrain);
    Object.assign(player, structuredClone(data.player), { moving: false });
    for (const r of residents) {
      const { pendingDecision, ...state } = data.residents.find((s) => s.id === r.id);
      Object.assign(r, structuredClone(state), { opportunity: null });
      activity.get(r.id).resumeDecision = pendingDecision;
    }
    conversation = residents.find((r) => r.id === data.conversationId) ?? null;
    exchange = conversation ? structuredClone(data.exchange ?? greeting(conversation, player.id)) : null;
    token = data.sequence ?? 0;
    if (data.living) world.living.restore(data.living);
    else if (data.version >= 2) throw new Error('Missing saved pockets');
    if (data.town) world.town.restore(data.town, data.terrain);
    else if (data.version >= 2) throw new Error('Missing saved town');
    refreshNavigation();
    for (const actor of actors) {
      if (actor.mode === 'walking' && !approach(actor, actor.actionTarget).ok)
        stop(actor, 'Saved destination is blocked');
      if (data.version === 1 && !data.living && actor.mode === 'watering')
        actor.activeTool = equipped(actor)?.id;
      if (
        actor.mode === 'watering' &&
        (equipped(actor)?.id !== actor.activeTool || !world.living.uses(actor, 'water', 'watering-can'))
      )
        throw new Error('Saved watering tool missing');
    }
    restored = true;
    return world;
  }
  return world;
}

export function restoreWorld(project, snapshot) {
  if (!snapshot?.mapId) throw new Error('Missing gameplay snapshot');
  return createWorld(project, snapshot.mapId).restore(snapshot);
}
