import { createNavigation, distance, heading, TALK_RANGE, WATER_RANGE } from './spatial.js';

const WALK_SPEED = 0.56;
const PLAYER_SPEED = 3.15;
const WATER_SECONDS = 2.3;

export function createWorld(project, mapId) {
  const source = project.maps.find((m) => m.id === mapId);
  if (!source) throw new Error('Unknown map ' + mapId);
  const map = structuredClone(source);
  const spawn = map.spawns[0];
  const nav = createNavigation(map, project.assets);
  const resident = spawn ? { ...spawn, y: nav.heightAt(spawn), mode: 'idle', progress: 0 } : null;
  const player = { ...map.player, y: nav.heightAt(map.player), moving: false };
  const listeners = new Set();
  let path = [];
  let retry = false;
  let token = 0;
  let active = false;
  const world = {
    map,
    placements: map.placements,
    resident,
    player,
    time: 0,
    trace: [],
    opportunity: null,
    lastOutcome: null,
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
      if (!active && resident) {
        active = true;
        trigger('spawn');
      }
    },
  };

  function record(kind, data) {
    world.trace.push({ time: Number(world.time.toFixed(3)), kind, ...structuredClone(data) });
    if (world.trace.length > 256) world.trace.shift();
  }
  function trigger(reason) {
    retry = false;
    world.opportunity = { token: ++token, reason };
    record('trigger', world.opportunity);
    for (const fn of listeners) fn(world.opportunity);
  }
  function outcome(status, reason, action) {
    world.lastOutcome = { status, reason, action };
    record('outcome', world.lastOutcome);
  }
  function targetDistance() {
    const box = nav.getBox(resident?.targetId);
    return box ? nav.targetDistance(resident, box) : Infinity;
  }
  function canTalk() {
    return (
      !!resident &&
      resident.mode !== 'talking' &&
      Math.hypot(distance(resident, player), resident.y - player.y) <= TALK_RANGE &&
      nav.terrainConnected(resident, player)
    );
  }
  function talk() {
    if (!canTalk()) return false;
    const interrupted = resident.mode;
    path = [];
    player.moving = false;
    resident.mode = 'talking';
    resident.rotation = heading(resident, player);
    player.rotation = heading(player, resident);
    outcome('interrupted', 'Player spoke within interaction range', interrupted);
    trigger('interruption');
    return true;
  }
  function dismiss() {
    if (resident?.mode !== 'talking') return false;
    resident.mode = 'idle';
    outcome('completed', 'Player dismissed the conversation', 'talk');
    trigger('dismissal');
    return true;
  }

  // Each opportunity accepts at most one proposal. Conversation, arrival and
  // completion issue fresh tokens even while a controller promise is pending.
  function propose(opportunityToken, action) {
    if (world.opportunity?.token !== opportunityToken) {
      record('stale', { token: opportunityToken, action, reason: 'Opportunity has changed' });
      return false;
    }
    world.opportunity = null;
    const type = action?.type;
    function reject(reason) {
      outcome('rejected', reason, type ?? 'unknown');
      retry = true;
      return false;
    }
    if (resident.mode === 'talking') {
      if (type !== 'listen') return reject('In conversation');
    } else if (type === 'wait') {
      resident.mode = 'waiting';
    } else if (type === 'walk' || type === 'water') {
      const bed = map.placements.find((p) => p.id === action.targetId);
      const box = nav.getBox(action.targetId);
      if (!bed || !box || bed.id !== resident.targetId || bed.assetId !== 'flower-bed')
        return reject('Invalid flower target');
      if (bed.wet) return reject('Bed already watered');
      if (type === 'walk') {
        const route = nav.route(resident, box);
        if (!route) return reject('No reachable edge of flower bed');
        path = route;
        resident.mode = 'walking';
      } else {
        if (targetDistance() > WATER_RANGE) return reject('Flower bed outside watering range');
        if (resident.toolAssetId !== 'watering-can') return reject('Resident needs a watering can');
        resident.mode = 'watering';
        resident.rotation = heading(resident, bed);
      }
    } else return reject('Unsupported resident action');
    outcome('accepted', 'Action valid', type);
    return true;
  }
  function movePlayer(dt, input) {
    player.moving = false;
    if (resident?.mode === 'talking') return;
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
  function advance(dt) {
    if (resident?.mode === 'walking') {
      const point = path[0];
      const remaining = distance(resident, point);
      resident.rotation = heading(resident, point);
      if (remaining <= WALK_SPEED * dt) {
        Object.assign(resident, point, { y: nav.heightAt(point) });
        path.shift();
        if (!path.length) {
          resident.mode = 'idle';
          outcome('completed', 'Reached the flower bed', 'walk');
          trigger('arrival');
        }
      } else {
        const ratio = (WALK_SPEED * dt) / remaining;
        resident.x += (point.x - resident.x) * ratio;
        resident.z += (point.z - resident.z) * ratio;
        resident.y = nav.heightAt(resident);
      }
    } else if (resident?.mode === 'watering') {
      resident.progress = Math.min(1, resident.progress + dt / WATER_SECONDS);
      if (resident.progress >= 1) {
        const bed = map.placements.find((p) => p.id === resident.targetId);
        bed.wet = true;
        resident.mode = 'idle';
        outcome('completed', 'Flowers watered', 'water');
        trigger('completion');
      }
    }
  }
  function step(seconds, input = { x: 0, z: 0 }) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    for (let remaining = seconds; remaining > 1e-9; remaining -= 1 / 30) {
      const dt = Math.min(remaining, 1 / 30);
      world.time += dt;
      if (retry) trigger('rejection');
      movePlayer(dt, input);
      advance(dt);
    }
  }
  return world;
}
