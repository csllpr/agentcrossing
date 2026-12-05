import { deepWaterLevel, featureBounds, submergedGroundRects, subtractRect, surfaceAt } from './terrain.js';

// A channel may deliberately cut a shelf, so these are authoring observations.
// Use the same horizontal sections as collision to retain even narrow strips.
export function shorelineChecks(map) {
  const terrain = map?.terrain;
  if (!Array.isArray(terrain?.features) || !(terrain.baseHeight > terrain.seaLevel)) return [];
  const rivers = terrain.features.filter((f) => f?.kind === 'river');
  const groundMap = { ...map, terrain: { ...terrain, features: terrain.features.filter((f) => f?.kind !== 'river') } };
  let shallows = submergedGroundRects(groundMap, terrain.seaLevel);
  if (!shallows.length) return [];
  for (const deep of submergedGroundRects(groundMap, deepWaterLevel(terrain)))
    shallows = shallows.flatMap((rect) => subtractRect(rect, deep));

  const checks = new Map();
  // Later river records supply the visible channel ID when channels overlap.
  for (const river of rivers.reverse()) {
    const cut = featureBounds(river);
    shallows = shallows.flatMap((rect) => {
      const x0 = Math.max(rect.x0, cut.x0), x1 = Math.min(rect.x1, cut.x1);
      const z0 = Math.max(rect.z0, cut.z0), z1 = Math.min(rect.z1, cut.z1);
      if (!(x1 > x0 && z1 > z0)) return [rect];
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
      const { featureId } = surfaceAt(groundMap, x, z);
      const key = [featureId, 'river', river.id].join('/');
      if (!checks.has(key))
        checks.set(key, { kind: 'channel-over-shallows', featureId, riverId: river.id, x, z });
      return subtractRect(rect, cut);
    });
  }

  for (const rect of shallows) {
    const midX = (rect.x0 + rect.x1) / 2, midZ = (rect.z0 + rect.z1) / 2;
    for (const [side, edge, limit, x, z] of [
      ['west', rect.x0, -map.width / 2, rect.x0, midZ],
      ['east', rect.x1, map.width / 2, rect.x1, midZ],
      ['north', rect.z0, -map.depth / 2, midX, rect.z0],
      ['south', rect.z1, map.depth / 2, midX, rect.z1],
    ]) {
      if (Math.abs(edge - limit) > 1e-8) continue;
      const surface = surfaceAt(map, x, z);
      if (surface.kind !== 'shallows') continue;
      const key = [surface.featureId, side].join('/');
      if (!checks.has(key))
        checks.set(key, { kind: 'shallows-at-map-edge', featureId: surface.featureId, side, x, z });
    }
  }
  return [...checks.values()];
}
