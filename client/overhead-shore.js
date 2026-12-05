import { beachGroundRects, deepWaterLevel, reachesWater, submergedGroundRects } from '../content/terrain.js';

export const oceanFill = '#85b9bd';

// The atlas and terrain editor show the same section through the ground that
// a walker encounters. Draw the water over roads, leaving bridge decks free.
export function overheadShore(map) {
  const terrain = map.terrain;
  if (!Array.isArray(terrain?.features)) return { sand: '', water: '' };
  if (!terrain.features.some((f) => reachesWater(f, terrain))) return { sand: '', water: '' };
  function fill(rects, colour) {
    const path = rects.map(({ x0, x1, z0, z1 }) => `M${x0} ${z0}H${x1}V${z1}H${x0}Z`).join('');
    return path ? `<path d="${path}" fill="${colour}" pointer-events="none"/>` : '';
  }
  return {
    sand: fill(beachGroundRects(map, 0.5), '#e7d1a6'),
    water: fill(submergedGroundRects(map, terrain.seaLevel), '#b7d9cd') +
      fill(submergedGroundRects(map, deepWaterLevel(terrain)), oceanFill),
  };
}
