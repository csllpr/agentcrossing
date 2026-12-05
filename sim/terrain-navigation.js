import { deepWaterBoxes, featureBounds, openWaterBoxes, surfaceAt } from '../content/terrain.js';

export function terrainNavigation(map, clearance) {
  const features = map.terrain?.features || [];
  const waterBoxes = [...openWaterBoxes(features), ...deepWaterBoxes(map)];
  const relief = features.filter((f) => f.kind === 'height' || f.kind === 'slope');
  const cuts = { x: new Set(), z: new Set() };
  for (const f of [...relief, ...features.filter((f) => f.kind === 'bridge')]) {
    const r = featureBounds(f);
    cuts.x.add(r.x0).add(r.x1);
    cuts.z.add(r.z0).add(r.z1);
  }
  // A segment may cross a whole cliff between two flat endpoints. Check every
  // rectangle boundary from both sides, independent of movement step length.
  function continuous(a, b) {
    if (!relief.length) return true;
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const length = Math.hypot(dx, dz);
    if (!length) return true;
    const times = [0, 1];
    for (const axis of ['x', 'z']) {
      const delta = b[axis] - a[axis];
      if (delta === 0) continue;
      for (const edge of cuts[axis]) {
        const t = (edge - a[axis]) / delta;
        if (t > 0 && t < 1) times.push(t);
      }
    }
    times.sort((i, j) => i - j);
    const height = (t) => surfaceAt(map, a.x + dx * t, a.z + dz * t).height;
    let previousHeight = height(0);
    for (let i = 1; i < times.length; i++) {
      const t0 = times[i - 1],
        t1 = times[i];
      if (t0 === t1) continue;
      // Compare one-sided limits at each boundary and the grade of the ramp.
      const epsilon = Math.min(1e-8 / length, (t1 - t0) / 4);
      const start = height(t0 + epsilon),
        end = height(t1 - epsilon);
      if (Math.abs(start - previousHeight) > 1e-6) return false;
      const middle = height((t1 + t0) / 2);
      const run = ((t1 - t0) * length) / 2;
      if (Math.abs(middle - start) > run + 1e-6 || Math.abs(end - middle) > run + 1e-6) return false;
      previousHeight = end;
    }
    return Math.abs(height(1) - previousHeight) < 1e-6;
  }

  const waypoints = [];
  for (const f of relief) {
    const r = featureBounds(f);
    for (const x of [r.x0 - clearance, r.x1 + clearance])
      for (const z of [r.z0 - clearance, r.z1 + clearance]) waypoints.push({ x, z });
    if (f.kind === 'slope') {
      waypoints.push({ x: f.x, z: f.z });
      if (f.uphill === 'north' || f.uphill === 'south') {
        waypoints.push({ x: f.x, z: r.z0 - clearance }, { x: f.x, z: r.z1 + clearance });
      } else {
        waypoints.push({ x: r.x0 - clearance, z: f.z }, { x: r.x1 + clearance, z: f.z });
      }
    }
  }
  for (const f of features.filter((f) => f.kind === 'bridge')) waypoints.push({ x: f.x, z: f.z });
  return { waterBoxes, continuous, waypoints };
}
