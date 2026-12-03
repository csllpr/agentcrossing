import { itemIconURL } from '../client/item-icons.js';
import { recordEditors } from './kit-records.js';
import { worldTemplates } from '../content/templates.js';
import { lifeItems, lifeRecipes, lifeStations, starterStock } from '../content/living.js';
import { townKitInspector } from './town-kit.js';
import { esc } from './symbols.js';

function editor(key, name, value) {
  return (
    '<details class="kit-editor"><summary>' +
    esc(name) +
    '</summary><textarea spellcheck="false" aria-label="' +
    esc(name) +
    '" data-kit="' +
    key +
    '">' +
    esc(JSON.stringify(value, null, 2)) +
    '</textarea><button data-action="apply-kit" data-id="' +
    key +
    '">Apply changes</button></details>'
  );
}
export function gameKits(project, map, selected) {
  const kit = project.lifeKit ?? {};
  const catalog = { ...lifeItems, ...kit.items };
  const controls =
    editor('templates', 'World templates', worldTemplates(project)) +
    editor(
      'starterKit',
      'Arrival pockets',
      map.player.starterKit ?? ['watering-can', 'apple', 'shovel', 'axe', 'seed', 'bait'],
    ) +
    editor('items', 'Item definitions', { ...lifeItems, ...kit.items }) +
    editor('recipes', 'Crafting and cooking recipes', { ...lifeRecipes, ...kit.recipes }) +
    editor('stock', 'Opening shop stock', { ...starterStock, ...kit.stock }) +
    editor('lifeStations', 'Facility positions', map.lifeStations ?? {});
  const names = Object.entries(lifeStations)
    .map(([key, name]) => '<dt>' + esc(key) + '</dt><dd>' + esc(name) + '</dd>')
    .join('');
  const records = Object.values(catalog)
    .map((item) => {
      const uses = [];
      for (const [id, r] of Object.entries({ ...lifeRecipes, ...kit.recipes }))
        if (r.output === item.id || Object.hasOwn(r.inputs || {}, item.id)) uses.push(r.name || id);
      if (item.actions?.length) uses.push('Actions: ' + item.actions.join(', '));
      if (item.appearanceAssetId) uses.push('Model: ' + item.appearanceAssetId);
      if (Object.hasOwn({ ...starterStock, ...kit.stock }, item.id)) uses.push('Market stock');
      const image = itemIconURL(item);
      return (
        '<li>' +
        (image ? '<img class="item-icon" alt="" src="' + image + '">' : esc(item.icon) + ' ') +
        esc(item.name) +
        '<small>' +
        esc([item.id, ...uses].join(' · ')) +
        '</small></li>'
      );
    })
    .join('');
  return (
    '<section class="kit-workspace"><header><h1>Game kits</h1><label>Starting map <select data-kit-map>' +
    project.maps
      .map(
        (m) =>
          '<option value="' +
          esc(m.id) +
          '"' +
          (m.id === map.id ? ' selected' : '') +
          '>' +
          esc(m.name) +
          '</option>',
      )
      .join('') +
    '</select></label></header><div class="kit-columns"><section><h2>Starting conditions</h2>' +
    recordEditors(project, map, selected) +
    '<details class="kit-editor"><summary>Project records</summary>' +
    controls +
    '</details>' +
    townKitInspector(map) +
    '</section><section><h2>Items and usages</h2><ul>' +
    records +
    '</ul><h2>Facility IDs</h2><dl>' +
    names +
    '</dl></section></div></section>'
  );
}
export function applyKit(project, map, key, value) {
  if (key === 'templates') project.templates = value;
  if (key === 'starterKit') map.player.starterKit = value;
  if (key === 'lifeStations') map.lifeStations = value;
  if (['items', 'recipes', 'stock'].includes(key)) (project.lifeKit ??= {})[key] = value;
}
