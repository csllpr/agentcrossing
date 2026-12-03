export const BODY_RADIUS = 0.32;

// Coordinates and elevations are metres. Features use centred X/Z footprints.
const terrainKinds = new Set(['height', 'slope', 'river', 'road', 'bridge']);
const directions = new Set(['north', 'south', 'east', 'west']);

export const featureBounds = (f) => ({
  x0: f.x - f.width / 2,
  x1: f.x + f.width / 2,
  z0: f.z - f.depth / 2,
  z1: f.z + f.depth / 2,
});

// Subtract the deck footprint before expanding water obstacles for an actor's
// body. This leaves the entrance to a flush, bank-to-bank bridge open.
function subtract(rect, deck) {
  const left = Math.max(rect.x0, deck.x0),
    right = Math.min(rect.x1, deck.x1);
  const top = Math.max(rect.z0, deck.z0),
    bottom = Math.min(rect.z1, deck.z1);
  if (left >= right || top >= bottom) return [rect];
  return [
    { ...rect, x1: left },
    { ...rect, x0: right },
    { ...rect, x0: left, x1: right, z1: top },
    { ...rect, x0: left, x1: right, z0: bottom },
  ].filter((r) => r.x1 > r.x0 && r.z1 > r.z0);
}

export function openWaterBoxes(features) {
  const decks = features.filter((f) => f?.kind === 'bridge').map(featureBounds);
  let channels = features.filter((f) => f?.kind === 'river').map((f) => ({ ...featureBounds(f), id: f.id }));
  for (const deck of decks) channels = channels.flatMap((channel) => subtract(channel, deck));
  return channels.map((r) => ({
    id: r.id,
    x: (r.x0 + r.x1) / 2,
    z: (r.z0 + r.z1) / 2,
    hx: (r.x1 - r.x0) / 2,
    hz: (r.z1 - r.z0) / 2,
    cos: 1,
    sin: 0,
  }));
}

export function containsFeature(feature, x, z) {
  return (
    feature != null &&
    Math.abs(x - feature.x) <= feature.width / 2 &&
    Math.abs(z - feature.z) <= feature.depth / 2
  );
}

function elevationAboveBase(feature, x, z) {
  if (feature.kind === 'height') return feature.rise;
  const alongX = feature.uphill === 'east' || feature.uphill === 'west';
  const offset = alongX ? (x - feature.x) / feature.width : (z - feature.z) / feature.depth;
  const downhill = feature.uphill === 'west' || feature.uphill === 'north';
  return feature.rise * (0.5 + (downhill ? -offset : offset));
}

function terrainSurface(map, x, z, groundOnly) {
  const terrain = map.terrain;
  if (!terrain) return { kind: 'land', height: 0 };
  const { baseHeight, seaLevel } = terrain;
  if (!groundOnly && (Math.abs(x) > map.width / 2 || Math.abs(z) > map.depth / 2))
    return { kind: 'ocean', height: seaLevel };
  let kind = 'land',
    rise = 0,
    reliefId,
    river,
    road;
  for (const f of terrain.features) {
    if (!containsFeature(f, x, z)) continue;
    if (f.kind === 'height' || f.kind === 'slope') {
      const candidate = elevationAboveBase(f, x, z);
      if (candidate > rise || (candidate === rise && kind === 'land')) {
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
  return { kind: road ? 'road' : kind, height: baseHeight + rise, featureId: road || reliefId };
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
      (!Number.isFinite(f.rise) || f.rise <= 0 || !Number.isFinite(terrain.baseHeight + f.rise))
    )
      report(owner, 'Rise must be a finite, positive elevation change.');
    if (f.kind === 'road' && f.surface !== undefined && !['dirt', 'stone'].includes(f.surface))
      report(owner, 'Road surface must be dirt or stone.');
    if (f.kind === 'slope' && !directions.has(f.uphill)) report(owner, 'Choose a cardinal uphill direction.');
  }
  const starts = Array.isArray(map.testStarts) ? map.testStarts : [];
  const water = starts.length ? openWaterBoxes(terrain.features) : [];
  for (const actor of [map.player, ...(Array.isArray(map.spawns) ? map.spawns : []), ...starts]) {
    if (!actor || !Number.isFinite(actor.x) || !Number.isFinite(actor.z)) continue;
    const surface = surfaceAt(map, actor.x, actor.z);
    if (surface.kind === 'river' || surface.kind === 'ocean') {
      const location = surface.featureId || 'the ocean';
      report(
        map.id + '/' + (actor.id || 'player'),
        'Start is in ' + location + '. Move it to land or a bridge.',
      );
    } else if (starts.includes(actor)) {
      const bank = water.find(
        (box) =>
          Math.abs(box.x - actor.x) <= box.hx + BODY_RADIUS &&
          Math.abs(box.z - actor.z) <= box.hz + BODY_RADIUS,
      );
      if (bank) report(map.id + '/' + actor.id, 'Leave enough space beside ' + bank.id + ' for the player.');
    }
  }
}
