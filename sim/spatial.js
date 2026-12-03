import { BODY_RADIUS, surfaceAt } from '../content/terrain.js';
import { terrainNavigation } from './terrain-navigation.js';

// Distances are metres. Positive headings turn +Z toward +X.
export const TALK_RANGE = 1.65;
export const WATER_RANGE = 0.85;
export { BODY_RADIUS };
export const distance = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
export const heading = (a, b) => (Math.atan2(b.x - a.x, b.z - a.z) * 180) / Math.PI;

function local(point, box) {
  const dx = point.x - box.x,
    dz = point.z - box.z;
  return { x: dx * box.cos - dz * box.sin, z: dx * box.sin + dz * box.cos };
}
function global(x, z, box) {
  return { x: box.x + x * box.cos + z * box.sin, z: box.z - x * box.sin + z * box.cos };
}
export function edgeDistance(point, box) {
  const p = local(point, box);
  return Math.hypot(Math.max(0, Math.abs(p.x) - box.hx), Math.max(0, Math.abs(p.z) - box.hz));
}

// Clip the segment against each axis of a box expanded by the actor's clearance.
function intersects(start, end, box, clearance = BODY_RADIUS) {
  if (
    Math.min(start.x, end.x) > box.maxX ||
    Math.max(start.x, end.x) < box.minX ||
    Math.min(start.z, end.z) > box.maxZ ||
    Math.max(start.z, end.z) < box.minZ
  )
    return false;
  const a = local(start, box),
    b = local(end, box);
  let from = 0,
    to = 1;
  for (const [axis, extent] of [
    ['x', box.hx + clearance],
    ['z', box.hz + clearance],
  ]) {
    const v = b[axis] - a[axis];
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(a[axis]) > extent) return false;
    } else {
      const t0 = (-extent - a[axis]) / v;
      const t1 = (extent - a[axis]) / v;
      from = Math.max(from, Math.min(t0, t1));
      to = Math.min(to, Math.max(t0, t1));
      if (from > to) return false;
    }
  }
  return true;
}

export function createNavigation(map, assets, fixtures = []) {
  const boxes = [...map.placements, ...fixtures].flatMap((p) => {
    const footprint = p.footprint || assets.find((a) => a.id === p.assetId)?.footprint;
    if (!footprint) return [];
    const angle = ((p.rotation || 0) * Math.PI) / 180;
    return [{ ...p, hx: footprint[0] / 2, hz: footprint[1] / 2, cos: Math.cos(angle), sin: Math.sin(angle) }];
  });
  const insideMap = (p) =>
    Math.abs(p.x) <= map.width / 2 - BODY_RADIUS && Math.abs(p.z) <= map.depth / 2 - BODY_RADIUS;
  const terrain = terrainNavigation(map, BODY_RADIUS + 0.04);
  const obstacles = [...boxes, ...terrain.waterBoxes];
  // Reject most town objects in world coordinates before clipping a segment
  // in each object's frame. Include the rotated actor clearance on both axes.
  for (const box of obstacles) {
    const c = Math.abs(box.cos),
      s = Math.abs(box.sin);
    const halfX = c * (box.hx + BODY_RADIUS) + s * (box.hz + BODY_RADIUS);
    const halfZ = s * (box.hx + BODY_RADIUS) + c * (box.hz + BODY_RADIUS);
    box.minX = box.x - halfX;
    box.maxX = box.x + halfX;
    box.minZ = box.z - halfZ;
    box.maxZ = box.z + halfZ;
  }
  const clear = (a, b) =>
    insideMap(b) && !obstacles.some((box) => intersects(a, b, box)) && terrain.continuous(a, b);
  const terrainConnected = (a, b) =>
    !terrain.waterBoxes.some((box) => intersects(a, b, box, 0)) && terrain.continuous(a, b);
  const heightAt = (p) => surfaceAt(map, p.x, p.z).height;
  function targetDistance(point, box) {
    if (!map.terrain) return edgeDistance(point, box);
    const p = local(point, box);
    const nearest = global(
      Math.max(-box.hx, Math.min(box.hx, p.x)),
      Math.max(-box.hz, Math.min(box.hz, p.z)),
      box,
    );
    if (!terrainConnected(point, nearest)) return Infinity;
    return Math.hypot(point.x - nearest.x, point.z - nearest.z, heightAt(point) - heightAt(box));
  }
  let corners;
  function obstacleCorners() {
    if (corners) return corners;
    const points = [...terrain.waypoints];
    for (const box of obstacles) {
      for (const i of [-1, 1]) {
        for (const j of [-1, 1]) {
          points.push(global(i * (box.hx + BODY_RADIUS + 0.04), j * (box.hz + BODY_RADIUS + 0.04), box));
        }
      }
    }
    corners = points.filter((p) => clear(p, p));
    return corners;
  }

  // Prefer a clear approach to the bed. Search around obstacles only when
  // every reachable edge needs a detour.
  function route(start, target, available = () => true, companions = []) {
    const goals = [];
    for (const i of [-1, 1])
      for (const k of [-0.85, 0, 0.85]) {
        goals.push(global(i * (target.hx + 0.53), target.hz * k, target));
        goals.push(global(target.hx * k, i * (target.hz + 0.53), target));
      }
    for (const buddy of companions) {
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6;
        goals.push({ x: buddy.x + 0.76 * Math.cos(angle), z: buddy.z + 0.76 * Math.sin(angle) });
      }
    }
    const approaches = goals
      .filter((p) => available(p) && clear(p, p) && targetDistance(p, target) <= WATER_RANGE)
      .sort((a, b) => distance(start, a) - distance(start, b));
    if (!approaches.length) return null;
    const direct = approaches.find((p) => clear(start, p));
    if (direct) return [direct];

    const turns = obstacleCorners();
    const nodes = [start, ...turns, ...approaches];
    const cost = nodes.map(() => Infinity);
    const remaining = nodes.map((p) => Math.min(...approaches.map((goal) => distance(p, goal))));
    const previous = [];
    const visited = new Set();
    cost[0] = 0;
    while (visited.size < nodes.length) {
      let next = -1;
      let best = Infinity;
      for (let i = 0; i < nodes.length; i++) {
        const estimate = cost[i] + remaining[i];
        if (!visited.has(i) && estimate < best) {
          next = i;
          best = estimate;
        }
      }
      if (next < 0) return null;
      if (next > turns.length) {
        const path = [];
        for (let i = next; i !== 0; i = previous[i]) path.unshift(nodes[i]);
        return path;
      }
      visited.add(next);
      for (let i = 1; i < nodes.length; i++) {
        const newCost = cost[next] + distance(nodes[next], nodes[i]);
        if (!visited.has(i) && newCost < cost[i] && clear(nodes[next], nodes[i])) {
          cost[i] = newCost;
          previous[i] = next;
        }
      }
    }
    return null;
  }
  return {
    clear,
    route,
    terrainConnected,
    targetDistance,
    heightAt,
    getBox: (id) => boxes.find((box) => box.id === id),
  };
}
