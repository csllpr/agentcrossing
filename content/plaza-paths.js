import { appearanceModel } from './appearance.js';

// Paths use placement coordinates in X/Z metres. A +90° heading turns +Z toward +X.
export const COTTAGE_STEP = Object.freeze({ x: -0.22, z: 2.39 });

const ENTRANCE_WIDTH = 1.33;
const clamp = (n, lower, upper) => Math.max(lower, Math.min(n, upper));

function roadFromFeature(f) {
  const eastWest = f.width >= f.depth;
  const dx = eastWest ? f.width / 2 : 0;
  const dz = eastWest ? 0 : f.depth / 2;
  return {
    id: f.id,
    cap: 'butt',
    width: eastWest ? f.depth : f.width,
    points: [
      [f.x - dx, f.z - dz],
      [f.x + dx, f.z + dz],
    ],
  };
}

function nearestRoad(roads, x, z) {
  let best;
  for (const road of roads) {
    const [[x1, z1], [x2, z2]] = road.points;
    const endX = clamp(x, x1, x2),
      endZ = clamp(z, z1, z2);
    const distance = Math.hypot(endX - x, endZ - z);
    if (!best || distance < best.distance) best = { road, endX, endZ, distance };
  }
  return best;
}

export function plazaPaths(map, assets, span = map.width) {
  // Older project files have the original plaza road and no terrain records.
  const roads = map.terrain
    ? (Array.isArray(map.terrain.features) ? map.terrain.features : [])
        .filter((f) => f?.kind === 'road')
        .map(roadFromFeature)
    : [
        {
          width: 2.8,
          points: [
            [-span / 2, 2],
            [span / 2, 2],
          ],
        },
      ];
  const cottages = new Map(assets.filter((a) => appearanceModel(a) === 'cottage').map((a) => [a.id, a]));
  const paths = [...roads];
  if (!roads.length) return paths;

  for (const house of map.placements) {
    const footprint = cottages.get(house.assetId)?.footprint;
    if (!footprint) continue;
    const angle = (house.rotation * Math.PI) / 180;
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    const x = house.x + COTTAGE_STEP.x * cos + COTTAGE_STEP.z * sin;
    const z = house.z - COTTAGE_STEP.x * sin + COTTAGE_STEP.z * cos;
    const { road, endX, endZ } = nearestRoad(roads, x, z);
    const eastWest = road.points[0][1] === road.points[1][1];
    // Plan the approach in road coordinates (along the lane, across the lane).
    const along = eastWest ? x : z,
      across = eastWest ? z : x;
    const lane = eastWest ? endZ : endX;
    const toward = eastWest ? cos : sin,
      side = eastWest ? sin : cos;
    const coord = (u, v) => (eastWest ? [u, v] : [v, u]);
    const points = [[x, z]];
    let junction = along;
    if ((lane - across) * toward < -1e-8) {
      const extent = (Math.abs(toward) * footprint[0] + Math.abs(side) * footprint[1]) / 2;
      junction = (eastWest ? house.x : house.z) + (side < -1e-8 ? -1 : 1) * (extent + ENTRANCE_WIDTH / 2);
      points.push(coord(junction, across));
    }
    if (across !== lane) points.push(coord(junction, lane));
    // A short return along the lane reaches its end if the door lies beyond it.
    const join = clamp(junction, road.points[0][eastWest ? 0 : 1], road.points[1][eastWest ? 0 : 1]);
    if (junction !== join) points.push(coord(join, lane));
    if (points.length > 1) paths.push({ width: ENTRANCE_WIDTH, points });
  }
  return paths;
}

// Each segment is cardinal. Clamping each axis gives its closest point,
// including the round cap at either end of a segment.
export function onPlazaPath(paths, x, z, margin = 0) {
  for (const { width, points, cap } of paths) {
    const radius = width / 2 + margin;
    if (radius <= 0) continue;
    for (let i = 1; i < points.length; i++) {
      const [startX, startZ] = points[i - 1];
      const [endX, endZ] = points[i];
      const dx = Math.max(Math.min(startX, endX) - x, x - Math.max(startX, endX), 0);
      const dz = Math.max(Math.min(startZ, endZ) - z, z - Math.max(startZ, endZ), 0);
      if (cap === 'butt' && ((startZ === endZ && dx > 0) || (startX === endX && dz > 0))) continue;
      if (dx * dx + dz * dz <= radius * radius) return true;
    }
  }
  return false;
}
