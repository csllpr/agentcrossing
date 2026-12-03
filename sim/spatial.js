import { surfaceAt } from '../content/terrain.js';
import { terrainNavigation } from './terrain-navigation.js';

// Distances are metres. Positive headings turn +Z toward +X.
export const TALK_RANGE = 1.65;
export const WATER_RANGE = 0.85;
export const BODY_RADIUS = 0.32;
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

export function createNavigation(map, assets) {
  const boxes = map.placements.flatMap((p) => {
    const footprint = assets.find((a) => a.id === p.assetId)?.footprint;
    if (!footprint) return [];
    const angle = (p.rotation * Math.PI) / 180;
    return [{ ...p, hx: footprint[0] / 2, hz: footprint[1] / 2, cos: Math.cos(angle), sin: Math.sin(angle) }];
  });
  const insideMap = (p) =>
    Math.abs(p.x) <= map.width / 2 - BODY_RADIUS && Math.abs(p.z) <= map.depth / 2 - BODY_RADIUS;
  const terrain = terrainNavigation(map, BODY_RADIUS + 0.04);
  const obstacles = [...boxes, ...terrain.waterBoxes];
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
  const corners = obstacles.flatMap((box) => {
    const points = [];
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        points.push(global(i * (box.hx + BODY_RADIUS + 0.04), j * (box.hz + BODY_RADIUS + 0.04), box));
    return points.filter((p) => clear(p, p));
  });

  corners.push(...terrain.waypoints.filter((p) => clear(p, p)));

  // Shortest path through visible obstacle corners to any accessible bed edge.
  function route(start, target) {
    const goals = [];
    for (const i of [-1, 1])
      for (const k of [-0.85, 0, 0.85]) {
        goals.push(global(i * (target.hx + 0.53), target.hz * k, target));
        goals.push(global(target.hx * k, i * (target.hz + 0.53), target));
      }
    const nodes = [
      start,
      ...corners,
      ...goals.filter((p) => clear(p, p) && targetDistance(p, target) <= WATER_RANGE),
    ];
    const cost = nodes.map(() => Infinity),
      previous = [],
      visited = new Set();
    cost[0] = 0;
    while (visited.size < nodes.length) {
      let next = -1;
      for (let i = 0; i < nodes.length; i++)
        if (!visited.has(i) && cost[i] < (next < 0 ? Infinity : cost[next])) next = i;
      if (next < 0) return null;
      if (next > corners.length) {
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
