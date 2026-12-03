import { BODY_RADIUS, containsFeature, surfaceAt } from './terrain.js';

// Site coordinates are metres in the authored map. A crossing is centred in its
// channel; the cliff marker straddles a north- or south-facing terrace edge.
export const townLayouts = {
  'garden-plaza': {
    council: { x: -9.6, z: -1.8 },
    pier: { x: -6.4, z: 8.8 },
    crossing: { x: 7.8, z: 5.6 },
    cliff: { x: -1, z: -5 },
  },
  'alder-bay': {
    council: { x: -2, z: -2.5 },
    pier: { x: 6.75, z: 43.9 },
    crossing: { x: 26, z: -6 },
    cliff: { x: -11, z: -24 },
  },
};

export function townSites(map) {
  const defaults = townLayouts[map.id];
  if (!defaults) return Object.keys(siteNames).every((id) => map.townSites?.[id]) ? map.townSites : {};
  return Object.fromEntries(
    Object.entries(defaults).map(([key, point]) => [key, { ...point, ...map.townSites?.[key] }]),
  );
}

export function crossingDeck(map, point = townSites(map).crossing) {
  const river =
    point && map.terrain?.features?.find((f) => f?.kind === 'river' && containsFeature(f, point.x, point.z));
  if (!river) return null;
  const acrossX = river.width < river.depth;
  return {
    id: 'works-crossing',
    name: 'Community footbridge',
    kind: 'bridge',
    x: acrossX ? river.x : point.x,
    z: acrossX ? point.z : river.z,
    width: acrossX ? river.width + 1.2 : 1.6,
    depth: acrossX ? 1.6 : river.depth + 1.2,
  };
}

export const siteNames = {
  council: 'Residents’ desk',
  pier: 'Shell Cay ferry',
  crossing: 'Footbridge survey',
  cliff: 'Ladder trail',
};

export const furniture = {
  lamp: { name: 'Amber reading lamp', width: 0.65, depth: 0.65 },
  chair: { name: 'Spindle chair', width: 0.8, depth: 0.85 },
  'blue-chair': { name: 'Indigo spindle chair', width: 0.8, depth: 0.85 },
  table: { name: 'Writing table', width: 1.45, depth: 0.86 },
  fence: { name: 'Picket fence', width: 1.1, depth: 0.25 },
};

export const townKits = [
  ['Cottage door', 'Cottage · paired room door', 'Enter, exit, upgrade the room'],
  ['Guest room', 'Cot · wardrobe · rug · wall panels', 'Lie down, dress, print and apply a pattern'],
  ['Furnishings', 'Chair · table · reading lamp', 'Place, push, pull, turn, remove, sit or switch the lamp'],
  [
    'Residents’ desk',
    'Permit · housing plot · goal card',
    'Obtain tools, fund public works, host a guest and claim rewards',
  ],
  [
    'Footbridge survey',
    'Pole · survey marker · timber deck',
    'Vault, propose, contribute and build a crossing',
  ],
  ['Ladder trail', 'Ladder · terrace', 'Climb up and down between the two trail markers'],
  [
    'Shell Cay ferry',
    'Ticket · destination dock · shell · campsite',
    'Depart, collect a shell, invite Rowan and sail home',
  ],
];

// Separating-axis test for centred, rotated footprints.
export function overlap(a, b, gap = 0) {
  const axes = (f) => {
    const r = ((f.rotation || 0) * Math.PI) / 180;
    return [
      [Math.cos(r), -Math.sin(r)],
      [Math.sin(r), Math.cos(r)],
    ];
  };
  const aAxes = axes(a),
    bAxes = axes(b);
  const projection = (f, axes, x, z) =>
    (f.width * Math.abs(axes[0][0] * x + axes[0][1] * z) +
      f.depth * Math.abs(axes[1][0] * x + axes[1][1] * z)) /
    2;
  return [...aAxes, ...bAxes].every(
    ([x, z]) =>
      Math.abs((a.x - b.x) * x + (a.z - b.z) * z) <
      projection(a, aAxes, x, z) + projection(b, bAxes, x, z) + gap,
  );
}

export function validateTownSites(map, report, assets = []) {
  if (map.townSites === undefined) return;
  const fail = (message) => report(map.id, message);
  if (!map.townSites || typeof map.townSites !== 'object' || Array.isArray(map.townSites))
    return fail('Town sites must be a coordinate record.');
  const occupied = (Array.isArray(map.placements) ? map.placements : []).flatMap((p) => {
    const dims = assets.find((a) => a.id === p?.assetId)?.footprint;
    return Array.isArray(dims) && p ? [{ ...p, width: dims[0], depth: dims[1] }] : [];
  });
  const starts = [
    map.player,
    ...(Array.isArray(map.spawns) ? map.spawns : []),
    ...(Array.isArray(map.testStarts) ? map.testStarts : []),
  ]
    .filter(Boolean)
    .map((p) => ({ ...p, width: 2 * BODY_RADIUS, depth: 2 * BODY_RADIUS }));
  for (const [id, point] of Object.entries(map.townSites)) {
    if (!Object.hasOwn(siteNames, id)) fail('Unknown town site ' + id);
    else if (
      !point ||
      ![point.x, point.z].every(Number.isFinite) ||
      Math.abs(point.x) > map.width / 2 ||
      Math.abs(point.z) > map.depth / 2
    )
      fail(siteNames[id] + ' must be inside the map.');
    else if (!map.terrain || Array.isArray(map.terrain.features)) {
      if (id === 'crossing') {
        const deck = crossingDeck(map, point);
        if (
          !deck ||
          surfaceAt(map, point.x, point.z).kind !== 'river' ||
          Math.abs(deck.x) + deck.width / 2 > map.width / 2 ||
          Math.abs(deck.z) + deck.depth / 2 > map.depth / 2 ||
          occupied.some((o) => overlap(deck, o))
        )
          fail('Centre the footbridge survey in open river water with clear banks.');
      } else if (id === 'cliff') {
        const ledges = [-0.75, 0.75].map((dz) => ({ ...point, z: point.z + dz, width: 0.64, depth: 0.64 }));
        if (
          Math.abs(
            surfaceAt(map, ledges[0].x, ledges[0].z).height - surfaceAt(map, ledges[1].x, ledges[1].z).height,
          ) < 0.5 ||
          ledges.some((p) => occupied.some((o) => overlap(o, p)))
        )
          fail('Place the ladder trail across two clear ledges.');
      } else {
        const f = { ...point, width: id === 'council' ? 1.25 : 0.75, depth: 0.65 };
        if (
          Math.abs(f.x) + f.width / 2 > map.width / 2 ||
          Math.abs(f.z) + f.depth / 2 > map.depth / 2 ||
          occupied.some((p) => overlap(f, p)) ||
          starts.some((p) => overlap(f, p)) ||
          ['river', 'ocean'].includes(surfaceAt(map, f.x, f.z).kind)
        )
          fail(siteNames[id] + ' needs clear ground away from buildings and arrivals.');
      }
    }
  }
}
