// Paths use placement coordinates in X/Z metres. A +90° heading turns +Z toward +X.
export const COTTAGE_STEP = Object.freeze({ x: -0.22, z: 2.39 });

const ROAD_Z = 2;
const ENTRANCE_WIDTH = 1.33;

export function plazaPaths(map, assets, span = map.width) {
  const paths = [
    {
      width: 2.8,
      points: [
        [-span / 2, ROAD_Z],
        [span / 2, ROAD_Z],
      ],
    },
  ];
  const footprint = assets.find((asset) => asset.id === 'house')?.footprint;
  if (!footprint) return paths;

  for (const house of map.placements.filter((p) => p.assetId === 'house')) {
    const angle = (house.rotation * Math.PI) / 180;
    const sin = Math.sin(angle),
      cos = Math.cos(angle);
    const x = house.x + COTTAGE_STEP.x * cos + COTTAGE_STEP.z * sin;
    const z = house.z - COTTAGE_STEP.x * sin + COTTAGE_STEP.z * cos;
    const points = [[x, z]];
    let junctionX = x;
    if ((ROAD_Z - z) * cos < -1e-8) {
      // When the entry faces away from the road, pass around the outside of
      // the rotated footprint before turning toward the main road.
      const side = sin < -1e-8 ? -1 : 1;
      const halfExtentX = (Math.abs(cos) * footprint[0] + Math.abs(sin) * footprint[1]) / 2;
      junctionX = house.x + side * (halfExtentX + ENTRANCE_WIDTH / 2);
      points.push([junctionX, z]);
    }
    points.push([junctionX, ROAD_Z]);
    paths.push({ width: ENTRANCE_WIDTH, points });
  }
  return paths;
}

// Each segment is cardinal. Clamping each axis gives its closest point,
// including the round cap at either end of a segment.
export function onPlazaPath(paths, x, z, margin = 0) {
  for (const { width, points } of paths) {
    const radius = width / 2 + margin;
    for (let i = 1; i < points.length; i++) {
      const [startX, startZ] = points[i - 1];
      const [endX, endZ] = points[i];
      const dx = Math.max(Math.min(startX, endX) - x, x - Math.max(startX, endX), 0);
      const dz = Math.max(Math.min(startZ, endZ) - z, z - Math.max(startZ, endZ), 0);
      if (dx * dx + dz * dz <= radius * radius) return true;
    }
  }
  return false;
}
