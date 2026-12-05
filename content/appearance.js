// IDs in these catalogs are stored in authored projects and saved games. The
// 'original' color keeps every shade and detail from the underlying recipe.
const colors = new Map(Object.entries({
  linen: '#eee3bf', honey: '#d7a467', clay: '#b87c57', umber: '#86583e', espresso: '#503a31',
  silver: '#aab4ba', charcoal: '#4e5159', copper: '#b97950', sand: '#e8c3a3',
  marigold: '#e2b655', coral: '#d57868', rose: '#be7084', sage: '#8eab80',
  lagoon: '#5d9a9a', indigo: '#657f9f', plum: '#916f91',
}));

export const appearanceColor = (id) => colors.get(id);

const title = (id) => id[0].toUpperCase() + id.slice(1);
const shape = (key, label, initial, choices) => ({
  key, label, initial,
  options: Object.entries(choices).map(([id, label]) => ({ id, label })),
});
const colorField = (key, label, ids) => ({
  key, label, initial: 'original',
  options: [
    { id: 'original', label: 'Original color' },
    ...ids.map((id) => ({ id, label: title(id), color: colors.get(id) })),
  ],
});

const dyes = ['linen', 'marigold', 'clay', 'coral', 'rose', 'sage', 'lagoon', 'indigo', 'plum', 'charcoal'];
const hairColors = ['espresso', 'umber', 'copper', 'honey', 'silver', 'charcoal'];
const furColors = ['linen', 'honey', 'copper', 'umber', 'silver', 'charcoal'];
const skinTones = ['sand', 'honey', 'clay', 'umber', 'espresso'];

function actorFields(tabby) {
  return [
    colorField('bodyColor', tabby ? 'Fur color' : 'Skin tone', tabby ? furColors : skinTones),
    shape('hairStyle', tabby ? 'Fur style' : 'Hair style', 'crop', {
      crop: tabby ? 'Smooth' : 'Short crop', bob: 'Bob', tuft: 'Tuft',
    }),
    colorField('hairColor', tabby ? 'Marking color' : 'Hair color', hairColors),
    shape('headwear', 'Headwear', tabby ? 'none' : 'brim', {
      none: 'None', brim: 'Brimmed hat', beanie: 'Beanie',
    }),
    colorField('hatColor', 'Hat color', dyes),
    shape('topStyle', 'Top', tabby ? 'apron' : 'shirt', {
      shirt: 'Shirt', apron: 'Apron', cardigan: 'Cardigan',
    }),
    colorField('topColor', 'Top color', dyes),
  ];
}

const dyed = [colorField('dyeColor', 'Dye color', dyes)];
const fields = new Map(Object.entries({
  villager: actorFields(false),
  tabby: actorFields(true),
  cottage: [
    shape('style', 'House style', 'cottage', { cottage: 'Cottage', timber: 'Timber frame', coastal: 'Coastal' }),
    shape('decoration', 'Window decoration', 'flowers', { flowers: 'Flower boxes', shutters: 'Shutters', plain: 'Plain' }),
    colorField('wallColor', 'Wall color', dyes),
    colorField('roofColor', 'Roof color', dyes),
  ],
  parkBench: dyed, marketStall: dyed, waypost: dyed, can: dyed,
}));

// Version-1 projects predate appearanceModel. Match their original source
// paths so catalog IDs can still be renamed or duplicated independently.
const legacy = new Map(Object.entries({
  player: 'villager', gardener: 'tabby', 'june-appearance': 'tabby', 'ellis-appearance': 'tabby',
  house: 'cottage', 'sage-cottage': 'cottage', 'blue-cottage': 'cottage',
  'park-bench': 'parkBench', 'market-stall': 'marketStall', waypost: 'waypost', 'watering-can': 'can',
}).map(([name, model]) => ['content/models/' + name + '.json', model]));

export function appearanceModel(asset) {
  if (!asset) return undefined;
  const source = asset.source ?? 'content/models/' + asset.id + '.json';
  return asset.appearanceModel ?? legacy.get(source) ?? asset.recipe?.model;
}

export const appearanceFields = (model) => fields.get(model) ?? [];

export function validateAppearance(model, appearance) {
  if (appearance === undefined) return [];
  if (!appearance || typeof appearance !== 'object' || Array.isArray(appearance))
    return ['Appearance must be a record of selected options.'];
  const problems = [];
  const slots = appearanceFields(model);
  for (const [key, value] of Object.entries(appearance)) {
    const field = slots.find((f) => f.key === key);
    if (!field) problems.push('Unknown appearance field ' + key + ' for this model.');
    else if (!field.options.some((o) => o.id === value)) problems.push('Unknown appearance option for ' + key + '.');
  }
  return problems;
}

// Later records override only the fields they select. A fresh object lets a
// wardrobe preview edit its selection without mutating the project or recipe.
export function resolveAppearance(model, ...layers) {
  const selection = {};
  for (const field of appearanceFields(model)) {
    selection[field.key] = field.initial;
    for (const layer of layers) {
      const value = layer?.[field.key];
      if (value !== undefined && field.options.some((o) => o.id === value)) selection[field.key] = value;
    }
  }
  return selection;
}

export function validateAppearanceRecipe(asset, recipe) {
  if (typeof recipe?.model !== 'string' || !recipe.model) return 'Expected a model family in the recipe.';
  const model = appearanceModel(asset);
  if (model && recipe?.model !== model)
    return 'The model recipe must use ' + model + ' to match the asset’s appearance fields.';
}
