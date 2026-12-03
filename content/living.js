// A definition describes all instances of an item. IDs remain stable across saves.
const itemRows = [
  ['watering-can', 'Watering can', '🪣', 12, 20],
  ['axe', 'Coppicing axe', '🪓', 12, 12],
  ['shovel', 'Spade', '♠', 10, 16],
  ['rod', 'Brook rod', '🎣', 12, 16],
  ['net', 'Butterfly net', '🦋', 10, 16],
  ['sling', 'Forked sling', '🪃', 8, 14],
  ['swimwear', 'River suit', '🩱', 8],
  ['pole', 'Vaulting pole', '🎋', 10, 20],
  ['ladder', 'Ash ladder', '🪜', 10, 20],
  ['apple', 'Honey apple', '🍎', 4],
  ['wood', 'Alder wood', '🪵', 3],
  ['ore', 'River iron', '🪨', 5],
  ['seed', 'Turnip seeds', '🌰', 2],
  ['crop', 'Gold turnip', '🌱', 6],
  ['daisy', 'Sun daisy', '🌼', 4],
  ['rose', 'Coral daisy', '🌸', 4],
  ['hybrid', 'Apricot daisy', '🏵', 10],
  ['sapling', 'Apple sapling', '🌳', 8],
  ['bait', 'Crumb bait', '🪱', 2],
  ['fish', 'Copper minnow', '🐟', 12],
  ['bug', 'Mintwing moth', '🦋', 9],
  ['creature', 'Pearl whelk', '🐚', 14],
  ['unassessed', 'Stone nodule', '🪨', 3],
  ['fossil', 'Spiral ammonite', '🐌', 16],
  ['present', 'Ribbon parcel', '🎁', 6],
  ['art', 'Little estuary print', '🖼', 16],
  ['dye', 'Indigo dye', '🎨', 3],
  ['chair', 'Alder chair', '🪑', 10],
  ['blue-chair', 'Indigo chair', '🪑', 14],
  ['table', 'Tea table', '🟫', 12],
  ['lamp', 'Reading lamp', '💡', 10],
  ['dish', 'Turnip potage', '🥣', 12],
  ['ticket', 'Ferry ticket', '🎟', 5],
  ['shell', 'Beach shell', '🐚', 2],
  ['festival-token', 'Festival token', '🎫', 5],
  ['fence-kit', 'Fence kit', '🪵', 5],
  ['lost-pouch', 'Embroidered pouch', '👛', 1],
];
export const lifeItems = Object.fromEntries(
  itemRows.map(([id, name, icon, price, durability]) => [
    id,
    { id, name, icon, price, ...(durability ? { durability } : {}) },
  ]),
);

export const lifeRecipes = {
  rod: { name: 'Brook rod', inputs: { wood: 2 }, output: 'rod', station: 'workshop' },
  chair: { name: 'Alder chair', inputs: { wood: 2 }, output: 'chair', station: 'workshop' },
  dish: { name: 'Turnip potage', inputs: { crop: 1 }, output: 'dish', station: 'kitchen' },
  'blue-chair': {
    name: 'Indigo chair',
    inputs: { chair: 1, dye: 1 },
    output: 'blue-chair',
    station: 'workshop',
  },
};
export const specimenIds = ['fish', 'bug', 'creature', 'fossil', 'art'];
export const lifeStations = {
  orchard: 'Apple orchard',
  quarry: 'Iron outcrop',
  patch: 'Kitchen garden',
  dig: 'Excavation plot',
  workshop: 'Joiner’s bench',
  kitchen: 'Soup stove',
  chest: 'Tool chest',
  shop: 'Market counter',
  stream: 'Fishing bank',
  meadow: 'Mintwing meadow',
  balloon: 'Ribbon balloon',
  museum: 'Field museum',
  mailbox: 'Village post',
  green: 'Music lawn',
};
export const starterStock = {
  axe: 2,
  shovel: 2,
  rod: 2,
  net: 2,
  sling: 2,
  swimwear: 2,
  pole: 2,
  ladder: 2,
  'watering-can': 2,
  seed: 8,
  daisy: 3,
  rose: 3,
  bait: 8,
  dye: 5,
  chair: 2,
  table: 2,
  lamp: 2,
  ticket: 5,
  'fence-kit': 5,
  apple: 5,
  crop: 4,
};

const toolVerbs = {
  'watering-can': ['water'],
  axe: ['chop'],
  shovel: ['strike', 'dig', 'excavate', 'uproot', 'transplant'],
  rod: ['cast', 'hook', 'reel'],
  net: ['swing', 'catch'],
  sling: ['aim', 'shoot'],
  pole: ['vault'],
  ladder: ['climb'],
  swimwear: ['swim', 'dive', 'catch', 'surface'],
};
for (const [id, actions] of Object.entries(toolVerbs)) {
  Object.assign(lifeItems[id], { actions, heldForm: id });
}
lifeItems['watering-can'].appearanceAssetId = 'watering-can';

// The held form supplies art and legacy defaults. Explicit authored capabilities
// determine whether the item can water a target, regardless of its catalog ID.
export function toolSupports(definition, verb, form) {
  if (!definition) return false;
  const heldForm = definition.heldForm || definition.id;
  const actions = definition.actions ?? lifeItems[heldForm]?.actions;
  return (verb === 'water' || heldForm === form) && Array.isArray(actions) && actions.includes(verb);
}

export function waterAppearance(definition) {
  return toolSupports(definition, 'water', 'watering-can')
    ? definition.appearanceAssetId || 'watering-can'
    : null;
}

export function requiredTool(type, targetId) {
  if (type === 'catch') return targetId === 'life:stream' ? 'swimwear' : 'net';
  if (type === 'surface') return null;
  return Object.keys(toolVerbs).find((id) => toolVerbs[id].includes(type)) || null;
}
export const marketProvider = {
  id: 'village-merchant',
  role: 'vendor',
  name: 'Market keeper',
  balance: 1500,
};

export function validateLifeKit(project, report) {
  const isRecord = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const validId = (id) =>
    /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(id) && !['constructor', 'prototype', '__proto__'].includes(id);
  const kit = project.lifeKit;
  if (kit !== undefined && !isRecord(kit)) return report('lifeKit', 'Expected an activity kit record.');
  for (const key of ['items', 'recipes', 'stock'])
    if (kit?.[key] !== undefined && !isRecord(kit[key])) report('lifeKit', key + ' needs keyed records.');
  const items = { ...lifeItems, ...kit?.items };
  const known = (id) => typeof id === 'string' && Object.hasOwn(items, id);
  const quantity = (n) => Number.isSafeInteger(n) && n > 0 && n <= 9999;
  for (const [id, d] of Object.entries(kit?.items || {})) {
    if (
      !validId(id) ||
      !isRecord(d) ||
      d.id !== id ||
      !d.name?.trim?.() ||
      !d.icon?.trim?.() ||
      !Number.isSafeInteger(d.price) ||
      d.price < 1 ||
      (d.durability !== undefined && !quantity(d.durability))
    )
      report('lifeKit/' + id, 'Expected an item name, icon, positive price and matching ID.');
    if (
      d?.actions !== undefined &&
      (!Array.isArray(d.actions) || !d.actions.every((verb) => typeof verb === 'string' && verb.trim()))
    )
      report('lifeKit/' + id, 'Tool actions must be a list of verb IDs.');
    if (toolSupports(d, 'water', 'watering-can') && !quantity(d.durability))
      report('lifeKit/' + id, 'A watering tool needs positive durability.');
    if (d?.appearanceAssetId && !project.assets?.some((a) => a.id === d.appearanceAssetId))
      report('lifeKit/' + id, 'Unknown appearance asset.');
  }
  for (const [id, r] of Object.entries({ ...lifeRecipes, ...kit?.recipes })) {
    if (
      !validId(id) ||
      !isRecord(r) ||
      !r.name?.trim?.() ||
      !known(r.output) ||
      !isRecord(r.inputs) ||
      !Object.keys(r.inputs).length ||
      !['workshop', 'kitchen'].includes(r.station) ||
      !Object.entries(r.inputs).every(([key, n]) => known(key) && quantity(n))
    )
      report('lifeKit/' + id, 'Recipe requires a valid station, output and ingredient counts.');
  }
  for (const [id, n] of Object.entries(kit?.stock || {})) {
    if (!known(id) || !(n === 0 || quantity(n)))
      report('lifeKit/stock', 'Unknown item or invalid stock quantity for ' + id + '.');
  }
  for (const map of project.maps || []) {
    if (!isRecord(map)) continue;
    for (const [kind, p] of Object.entries(map.lifeStations || {})) {
      if (
        !Object.hasOwn(lifeStations, kind) ||
        !isRecord(p) ||
        (p.placementId
          ? !map.placements?.some((t) => t.id === p.placementId)
          : ![p.x, p.z].every(Number.isFinite) ||
            Math.abs(p.x) > map.width / 2 ||
            Math.abs(p.z) > map.depth / 2)
      )
        report(map.id, 'Station ' + kind + ' needs a valid placement or a position on the map.');
    }
    for (const [owner, kit] of [
      ['player', map.player?.starterKit],
      ...(map.spawns || []).map((s) => [s.id, s.equipment]),
    ]) {
      if (kit === undefined) continue;
      let slots = 0;
      if (!Array.isArray(kit)) {
        report(map.id + '/' + owner, 'Expected a list of starter items.');
        continue;
      }
      for (const entry of kit) {
        const id = typeof entry === 'string' ? entry : entry?.definitionId;
        const n = entry?.count ?? 1;
        if (!known(id) || !quantity(n))
          report(map.id + '/' + owner, 'Unknown starter item or invalid count.');
        else slots += items[id].durability ? n : Math.ceil(n / 10);
      }
      if (slots > 18) report(map.id + '/' + owner, 'Starter items exceed eighteen pockets.');
    }
  }
}
