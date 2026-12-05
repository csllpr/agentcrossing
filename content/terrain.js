export const BODY_RADIUS = 0.32;
export const MAX_WADING_DEPTH = 0.45;

export const deepWaterLevel = (terrain) => terrain.seaLevel - MAX_WADING_DEPTH - 1e-8;
export const isOpenWater = (kind) => kind === 'river' || kind === 'ocean' || kind === 'deep-water';

export function reachesWater(feature, terrain) {
  return (feature?.kind === 'height' || feature?.kind === 'slope') &&
    terrain.baseHeight + feature.rise <= terrain.seaLevel;
}

// Coordinates and elevations are metres. Features use centred X/Z footprints.
const terrainKinds = new Set(['height', 'slope', 'river', 'road', 'bridge']);
const directions = new Set(['north', 'south', 'east', 'west']);

export const featureBounds = (f) => ({
  x0: f.x - f.width / 2,
  x1: f.x + f.width / 2,
  z0: f.z - f.depth / 2,
  z1: f.z + f.depth / 2,
});

export function subtractRect(rect, cut) {
  const left = Math.max(rect.x0, cut.x0),
    right = Math.min(rect.x1, cut.x1);
  const top = Math.max(rect.z0, cut.z0),
    bottom = Math.min(rect.z1, cut.z1);
  if (left >= right || top >= bottom) return [rect];
  return [
    { ...rect, x1: left },
    { ...rect, x0: right },
    { ...rect, x0: left, x1: right, z1: top },
    { ...rect, x0: left, x1: right, z0: bottom },
  ].filter((r) => r.x1 > r.x0 && r.z1 > r.z0);
}

export function openWaterBoxes(features) {
  // Remove decks before expanding water obstacles for an actor's body.
  // This leaves the approach to a bank-to-bank bridge open.
  const decks = features.filter((f) => f?.kind === 'bridge').map(featureBounds);
  let channels = features.filter((f) => f?.kind === 'river').map((f) => ({ ...featureBounds(f), id: f.id }));
  for (const deck of decks) channels = channels.flatMap((channel) => subtractRect(channel, deck));
  return channels.map(waterBox);
}

function waterBox(r) {
  return {
    id: r.id,
    x: (r.x0 + r.x1) / 2,
    z: (r.z0 + r.z1) / 2,
    hx: (r.x1 - r.x0) / 2,
    hz: (r.z1 - r.z0) / 2,
    cos: 1,
    sin: 0,
  };
}

export function containsFeature(feature, x, z) {
  return (
    feature != null &&
    Math.abs(x - feature.x) <= feature.width / 2 &&
    Math.abs(z - feature.z) <= feature.depth / 2
  );
}

export function elevationAboveBase(feature, x, z) {
  if (feature.kind === 'height') return feature.rise;
  const alongX = feature.uphill === 'east' || feature.uphill === 'west';
  const offset = alongX ? (x - feature.x) / feature.width : (z - feature.z) / feature.depth;
  const towardHighEnd = feature.uphill === 'west' || feature.uphill === 'north' ? -offset : offset;
  return feature.rise * 0.5 + Math.abs(feature.rise) * towardHighEnd;
}

// The intersection of a cardinal incline with a horizontal plane is a straight
// line. Clip at that exact location so narrow channels survive at any map scale.
export function submergedGroundRects(map, level, includeGround) {
  const terrain = map.terrain;
  if (!Array.isArray(terrain?.features) || !Number.isFinite(level)) return [];
  const island = { x0: -map.width / 2, x1: map.width / 2, z0: -map.depth / 2, z1: map.depth / 2 };
  const low = [], high = [];
  if (!includeGround && terrain.baseHeight < level) low.push(island);
  for (const f of terrain.features) {
    if (!f || !['height', 'slope', 'river', 'bridge'].includes(f.kind)) continue;
    const bounds = featureBounds(f);
    const rect = {
      id: f.id, x0: Math.max(island.x0, bounds.x0), x1: Math.min(island.x1, bounds.x1),
      z0: Math.max(island.z0, bounds.z0), z1: Math.min(island.z1, bounds.z1),
    };
    if (!(rect.x0 < rect.x1 && rect.z0 < rect.z1)) continue;
    // Neither a river channel nor a deck exposes the relief beneath it.
    if (f.kind === 'river' || f.kind === 'bridge') {
      high.push(rect);
      continue;
    }
    const first = terrain.baseHeight + elevationAboveBase(f, rect.x0, rect.z0);
    const last = terrain.baseHeight + elevationAboveBase(f, rect.x1, rect.z1);
    if (!Number.isFinite(first) || !Number.isFinite(last)) continue;
    const include = !includeGround || includeGround(f);
    if (Math.min(first, last) >= level) high.push(rect);
    else if (Math.max(first, last) <= level) {
      if (include) low.push(rect);
    } else {
      const alongX = f.uphill === 'east' || f.uphill === 'west';
      const start = alongX ? 'x0' : 'z0', end = alongX ? 'x1' : 'z1';
      const cut = rect[start] + (rect[end] - rect[start]) * ((level - first) / (last - first));
      if (include) low.push({ ...rect, [first < level ? end : start]: cut });
      high.push({ ...rect, [first < level ? start : end]: cut });
    }
  }
  // Overlapping relief uses the highest ground. Keep the union of the lower
  // pieces, excluding everything covered by a higher surface.
  const result = [];
  for (const rect of low) {
    let pieces = [rect];
    for (const cut of [...high, ...result]) {
      pieces = pieces.flatMap((piece) => subtractRect(piece, cut));
      if (!pieces.length) break;
    }
    result.push(...pieces);
  }
  return result;
}

// A low terrace can form dry sand across several beach slopes. Its colour
// follows the resolved elevation throughout their combined footprints.
export function beachGroundRects(map, heightAboveSea) {
  const level = Math.min(map.terrain.baseHeight, map.terrain.seaLevel + heightAboveSea);
  return submergedGroundRects(map, level, (f) => reachesWater(f, map.terrain));
}

export function deepWaterBoxes(map) {
  if (!map.terrain) return [];
  return submergedGroundRects(map, deepWaterLevel(map.terrain)).map(waterBox);
}

function terrainSurface(map, x, z, groundOnly) {
  const terrain = map.terrain;
  if (!terrain) return { kind: 'land', height: 0 };
  const { baseHeight, seaLevel } = terrain;
  if (!groundOnly && (Math.abs(x) > map.width / 2 || Math.abs(z) > map.depth / 2))
    return { kind: 'ocean', height: seaLevel };
  let kind = 'land',
    rise,
    reliefId,
    river,
    road;
  for (const f of terrain.features) {
    if (!containsFeature(f, x, z)) continue;
    if (f.kind === 'height' || f.kind === 'slope') {
      const candidate = elevationAboveBase(f, x, z);
      if (rise === undefined || candidate > rise) {
        rise = candidate;
        kind = f.kind;
        reliefId = f.id;
      }
    } else if (!groundOnly) {
      if (f.kind === 'bridge') return { kind: 'bridge', height: baseHeight, featureId: f.id };
      if (f.kind === 'river') river = f.id;
      if (f.kind === 'road') road = f.id;
    }
  }
  if (river) return { kind: 'river', height: seaLevel, featureId: river };
  const height = baseHeight + (rise ?? 0);
  if (height < deepWaterLevel(terrain)) return { kind: 'deep-water', height, featureId: reliefId };
  if (height < seaLevel) return { kind: 'shallows', height, featureId: reliefId };
  return { kind: road ? 'road' : kind, height, featureId: road || reliefId };
}

export function groundHeight(map, x, z) {
  return terrainSurface(map, x, z, true).height;
}

export function surfaceAt(map, x, z) {
  return terrainSurface(map, x, z, false);
}

export function validateTerrain(map, report, usedIds = new Set()) {
  const terrain = map.terrain;
  if (terrain === undefined) return; // Older plaza records use the flat layout.
  if (!terrain || typeof terrain !== 'object' || Array.isArray(terrain)) {
    report(map.id, 'Expected a terrain record.');
    return;
  }
  if (
    !Number.isFinite(terrain.baseHeight) ||
    !Number.isFinite(terrain.seaLevel) ||
    terrain.baseHeight <= terrain.seaLevel
  )
    report(map.id, 'Land elevation must be finite and higher than the ocean level.');
  if (!Array.isArray(terrain.features)) {
    report(map.id, 'Terrain features must be a list.');
    return;
  }
  for (const [index, f] of terrain.features.entries()) {
    const owner = map.id + '/' + (f?.id || 'terrain.features[' + index + ']');
    if (!f || typeof f.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(f.id)) {
      report(owner, 'Expected a terrain feature with a stable ID.');
      continue;
    }
    if (usedIds.has(f.id)) report(owner, 'Duplicate local ID.');
    usedIds.add(f.id);
    if (!terrainKinds.has(f.kind)) report(owner, 'Unknown terrain feature kind.');
    if (typeof f.name !== 'string' || !f.name.trim()) report(owner, 'Feature name is required.');
    if (![f.x, f.z, f.width, f.depth].every(Number.isFinite) || f.width <= 0 || f.depth <= 0)
      report(owner, 'Terrain footprint needs finite X/Z and positive width/depth.');
    else if (
      Math.abs(f.x) + f.width / 2 > map.width / 2 + 1e-8 ||
      Math.abs(f.z) + f.depth / 2 > map.depth / 2 + 1e-8
    )
      report(owner, 'Terrain footprint extends beyond the island.');
    if (
      (f.kind === 'slope' || f.kind === 'height') &&
      (!Number.isFinite(f.rise) || f.rise === 0 || !Number.isFinite(terrain.baseHeight + f.rise))
    )
      report(owner, 'Rise must be finite and nonzero and give a finite elevation.');
    if (f.kind === 'road' && f.surface !== undefined && !['dirt', 'stone'].includes(f.surface))
      report(owner, 'Road surface must be dirt or stone.');
    if (f.kind === 'slope' && !directions.has(f.uphill)) report(owner, 'Choose a cardinal uphill direction.');
  }
  const starts = Array.isArray(map.testStarts) ? map.testStarts : [];
  const actors = [map.player, ...(Array.isArray(map.spawns) ? map.spawns : []), ...starts].filter(Boolean);
  const deep = actors.length ? deepWaterBoxes(map) : [];
  const water = starts.length ? [...openWaterBoxes(terrain.features), ...deep] : [];
  for (const actor of actors) {
    if (!Number.isFinite(actor.x) || !Number.isFinite(actor.z)) continue;
    const surface = surfaceAt(map, actor.x, actor.z);
    if (isOpenWater(surface.kind)) {
      const location = surface.featureId || 'the ocean';
      report(
        map.id + '/' + (actor.id || 'player'),
        'Start is in deep water at ' + location + '. Move it to walkable ground or a bridge.',
      );
    } else {
      const bank = (starts.includes(actor) ? water : deep).find(
        (box) =>
          Math.abs(box.x - actor.x) <= box.hx + BODY_RADIUS &&
          Math.abs(box.z - actor.z) <= box.hz + BODY_RADIUS,
      );
      if (bank) report(map.id + '/' + (actor.id || 'player'), 'Leave enough space beside ' + bank.id + ' to stand.');
    }
  }
}
