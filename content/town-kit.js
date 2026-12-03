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
  if (!defaults) return {};
  return Object.fromEntries(
    Object.entries(defaults).map(([key, point]) => [key, { ...point, ...map.townSites?.[key] }]),
  );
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

export function validateTownSites(map, report) {
  if (map.townSites === undefined) return;
  const fail = (message) => report(map.id, message);
  if (!map.townSites || typeof map.townSites !== 'object' || Array.isArray(map.townSites))
    return fail('Town sites must be a coordinate record.');
  for (const [id, point] of Object.entries(map.townSites)) {
    if (!Object.hasOwn(siteNames, id)) fail('Unknown town site ' + id);
    else if (
      !point ||
      ![point.x, point.z].every(Number.isFinite) ||
      Math.abs(point.x) > map.width / 2 ||
      Math.abs(point.z) > map.depth / 2
    )
      fail(siteNames[id] + ' must be inside the map.');
  }
}
