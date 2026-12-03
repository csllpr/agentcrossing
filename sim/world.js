import { createDayClock } from './day-clock.js';
import { createNavigation, distance, heading, TALK_RANGE, WATER_RANGE } from './spatial.js';

const WALK_SPEED = 0.56;
const PLAYER_SPEED = 3.15;
const WATER_SECONDS = 2.3;

export function createWorld(project, mapId, startId) {
  const source = project.maps.find((m) => m.id === mapId);
  if (!source) throw new Error('Unknown map ' + mapId);
  const map = structuredClone(source);
  const nav = createNavigation(map, project.assets);
  if (startId != null) {
    const start = map.testStarts?.find((s) => s.id === startId);
    if (!start) throw new Error('Unknown test start on ' + map.name + ': ' + startId);
    if (!nav.clear(start, start))
      throw new Error(start.name + ' is blocked. Move the test start in Backstage.');
    Object.assign(map.player, { x: start.x, z: start.z, rotation: start.rotation });
  }
  const residents = map.spawns.map((spawn) => ({
    ...spawn,
    y: nav.heightAt(spawn),
    mode: 'idle',
    progress: 0,
    opportunity: null,
    lastOutcome: null,
  }));
  const resident = residents[0] || null;
  const activity = new Map(residents.map((r) => [r.id, { path: [], retry: false }]));
  const player = { ...map.player, y: nav.heightAt(map.player), moving: false };
  const listeners = new Set();
  let token = 0;
  let active = false;
  let conversation = null;
  const world = {
    map,
    placements: map.placements,
    residents,
    resident,
    player,
    time: 0,
    trace: [],
    get opportunity() {
      return resident?.opportunity ?? null;
    },
    get lastOutcome() {
      return resident?.lastOutcome ?? null;
    },
    get conversationResident() {
      return conversation;
    },
    talkCandidate,
    record,
    propose,
    step,
    canTalk,
    talk,
    dismiss,
    targetDistance,
    onOpportunity(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    start() {
      if (active) return;
      active = true;
      for (const r of residents) trigger(r, 'spawn');
    },
  };

  world.clock = createDayClock(() => world.time);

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
    record('outcome', { residentId: r.id, ...r.lastOutcome });
  }
  function targetDistance(id = resident?.id) {
    const r = residents.find((r) => r.id === id);
    const box = nav.getBox(r?.targetId);
    return box ? nav.targetDistance(r, box) : Infinity;
  }
  function talkCandidate(id) {
    if (conversation) return null;
    let closest = null,
      limit = TALK_RANGE;
    for (const r of residents) {
      if (id !== undefined && r.id !== id) continue;
      const range = Math.hypot(distance(r, player), r.y - player.y);
      if (range <= limit && nav.terrainConnected(r, player)) {
        closest = r;
        limit = range;
      }
    }
    return closest;
  }
  function canTalk(id) {
    return talkCandidate(id) !== null;
  }
  function talk(id) {
    const r = talkCandidate(id);
    if (!r) return false;
    conversation = r;
    const interrupted = r.mode;
    activity.get(r.id).path = [];
    player.moving = false;
    r.mode = 'talking';
    r.rotation = heading(r, player);
    player.rotation = heading(player, r);
    outcome(r, 'interrupted', 'Player spoke within interaction range', interrupted);
    trigger(r, 'interruption');
    return true;
  }
  function dismiss() {
    if (!conversation) return false;
    const r = conversation;
    conversation = null;
    r.mode = 'idle';
    outcome(r, 'completed', 'Player dismissed the conversation', 'talk');
    trigger(r, 'dismissal');
    return true;
  }

  // Each opportunity accepts at most one proposal. Conversation, arrival and
  // completion issue fresh tokens even while a controller promise is pending.
  function propose(opportunityToken, action, residentId) {
    const r =
      residentId === undefined
        ? residents.find((actor) => actor.opportunity?.token === opportunityToken)
        : residents.find((actor) => actor.id === residentId);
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
    const state = activity.get(r.id);
    const type = action?.type;
    function reject(reason) {
      outcome(r, 'rejected', reason, type ?? 'unknown');
      state.retry = true;
      return false;
    }
    if (r.mode === 'talking') {
      if (type !== 'listen') return reject('In conversation');
    } else if (type === 'wait') {
      r.mode = 'waiting';
    } else if (type === 'walk' || type === 'water') {
      const bed = map.placements.find((p) => p.id === action.targetId);
      const box = nav.getBox(action.targetId);
      if (!bed || !box || bed.id !== r.targetId || bed.assetId !== 'flower-bed')
        return reject('Invalid flower target');
      if (bed.wet) return reject('Bed already watered');
      if (type === 'walk') {
        const route = nav.route(r, box);
        if (!route) return reject('No reachable edge of flower bed');
        state.path = route;
        r.mode = 'walking';
      } else {
        if (targetDistance(r.id) > WATER_RANGE) return reject('Flower bed outside watering range');
        if (r.toolAssetId !== 'watering-can') return reject('Resident needs a watering can');
        if (residents.some((other) => other.mode === 'watering' && other.targetId === bed.id))
          return reject('Another resident is watering this bed');
        r.mode = 'watering';
        r.rotation = heading(r, bed);
      }
    } else return reject('Unsupported resident action');
    outcome(r, 'accepted', 'Action valid', type);
    return true;
  }
  function movePlayer(dt, input) {
    player.moving = false;
    if (conversation) return;
    const len = Math.hypot(input.x, input.z);
    if (!Number.isFinite(len) || len === 0) return;
    const scale = (dt * PLAYER_SPEED) / Math.max(1, len);
    const next = { x: player.x + input.x * scale, z: player.z + input.z * scale };
    // Slide along a blocked axis so corners don't swallow directional input.
    const end = [next, { x: next.x, z: player.z }, { x: player.x, z: next.z }].find(
      (p) => distance(player, p) > 0 && nav.clear(player, p),
    );
    if (end) {
      player.rotation = heading(player, end);
      Object.assign(player, end, { y: nav.heightAt(end), moving: true });
    }
  }
  function advance(r, dt) {
    if (r.mode === 'walking') {
      const { path } = activity.get(r.id);
      const point = path[0];
      const remaining = distance(r, point);
      r.rotation = heading(r, point);
      if (remaining <= WALK_SPEED * dt) {
        Object.assign(r, point, { y: nav.heightAt(point) });
        path.shift();
        if (!path.length) {
          r.mode = 'idle';
          outcome(r, 'completed', 'Reached the flower bed', 'walk');
          trigger(r, 'arrival');
        }
      } else {
        const ratio = (WALK_SPEED * dt) / remaining;
        r.x += (point.x - r.x) * ratio;
        r.z += (point.z - r.z) * ratio;
        r.y = nav.heightAt(r);
      }
    } else if (r.mode === 'watering') {
      r.progress = Math.min(1, r.progress + dt / WATER_SECONDS);
      if (r.progress >= 1) {
        const bed = map.placements.find((p) => p.id === r.targetId);
        bed.wet = true;
        r.mode = 'idle';
        outcome(r, 'completed', 'Flowers watered', 'water');
        trigger(r, 'completion');
      }
    }
  }
  function step(seconds, input = { x: 0, z: 0 }) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    for (let remaining = seconds; remaining > 1e-9; remaining -= 1 / 30) {
      const dt = Math.min(remaining, 1 / 30);
      world.time += dt;
      for (const r of residents) if (activity.get(r.id).retry) trigger(r, 'rejection');
      movePlayer(dt, input);
      for (const r of residents) advance(r, dt);
    }
  }
  return world;
}
