import { lifeLayouts } from '../content/living-layouts.js';
import { lifeStations } from '../content/living.js';
import { surfaceAt } from '../content/terrain.js';
import { townSites } from '../content/town-kit.js';
import { createNavigation, distance } from './spatial.js';

// Small, authored facilities fit the spaces between existing landmarks.
// Search nearby level ground when a Backstage edit obstructs a default point.
function bank(map, nav, origin) {
  const spots = [];
  for (const river of map.terrain?.features.filter((f) => f.kind === 'river') || []) {
    for (const side of [-1, 1]) {
      const vertical = river.depth >= river.width;
      const length = vertical ? river.depth : river.width;
      for (let offset = -length / 2 + 1; offset < length / 2; offset += 1) {
        const water = vertical
          ? { x: river.x + side * (river.width / 2 - 0.3), z: river.z + offset }
          : { x: river.x + offset, z: river.z + side * (river.depth / 2 - 0.3) };
        const spot = {
          x: water.x + (vertical ? side * 1.3 : 0),
          z: water.z + (vertical ? 0 : side * 1.3),
          water,
        };
        if (nav.clear(spot, spot) && surfaceAt(map, water.x, water.z).kind === 'river') spots.push(spot);
      }
    }
  }
  return spots.sort((a, b) => distance(a, origin) - distance(b, origin))[0];
}
export function createSites(world, project) {
  const { map } = world;
  const nav = createNavigation(map, project.assets);
  const layout = lifeLayouts[map.id] || lifeLayouts['garden-plaza'];
  const sites = [];
  const protectedPoints = [
    ...Object.values(townSites(map)),
    ...map.spawns,
    map.player,
    ...(map.testStarts || []),
  ];
  const footprints = {
    orchard: [0.42, 0.42],
    quarry: [0.95, 0.7],
    workshop: [1.32, 0.88],
    kitchen: [1.08, 0.84],
    chest: [1.1, 0.66],
    shop: [1.3, 0.86],
    museum: [1.32, 0.86],
    mailbox: [0.34, 0.36],
    stream: [0.4, 0.15],
  };
  function fits(point, kind) {
    const [w, d] = footprints[kind] || [0.4, 0.4];
    const check = [
      point,
      ...[-1, 1].flatMap((i) => [-1, 1].map((j) => ({ x: point.x + (i * w) / 2, z: point.z + (j * d) / 2 }))),
    ];
    return (
      check.every((p) => nav.clear(p, p)) &&
      sites.every((s) => distance(s, point) > 1.65) &&
      protectedPoints.every((p) => distance(p, point) > 1.5)
    );
  }
  const stream = map.lifeStations?.stream;
  const bankOrigin = stream?.placementId ? map.placements.find((p) => p.id === stream.placementId) : stream;
  const shore = bank(map, nav, bankOrigin || layout.stream || map.player);
  for (const [kind, name] of Object.entries(lifeStations)) {
    const override = map.lifeStations?.[kind];
    let point;
    let bound;
    if (override?.placementId) bound = map.placements.find((p) => p.id === override.placementId);
    else if (!override && kind === 'shop') bound = map.placements.find((p) => p.assetId === 'market-stall');
    if (kind === 'stream' && shore) {
      point = shore;
      bound = null;
    } else if (bound) point = { x: bound.x, z: bound.z, placementId: bound.id };
    else if (override) point = { ...override };
    else {
      const { x, z } = layout[kind] || { x: 3.8, z: 4.4 };
      const candidates = [];
      for (let dx = -5; dx <= 5; dx++)
        for (let dz = -5; dz <= 5; dz++) candidates.push({ x: x + dx, z: z + dz });
      point = candidates
        .sort((a, b) => distance(a, { x, z }) - distance(b, { x, z }))
        .find((p) => fits(p, kind));
    }
    if (!point) continue;
    const footprint = footprints[kind];
    sites.push({
      id: 'life:' + kind,
      kind,
      name,
      ...point,
      width: footprint?.[0] || 0.65,
      depth: footprint?.[1] || 0.65,
      ...(footprint && !bound ? { footprint } : {}),
      rotation: 0,
    });
  }
  return sites;
}
