import { lifeItems, lifeRecipes, lifeStations, starterStock } from '../content/living.js';
import { lifeLayouts } from '../content/living-layouts.js';
import { worldTemplates } from '../content/templates.js';
import { esc } from './symbols.js';

const select = (name, entries, value, attr = '') =>
  '<select name="' +
  name +
  '" ' +
  attr +
  '>' +
  entries
    .map(
      ([id, label]) =>
        '<option value="' +
        esc(id) +
        '"' +
        (id === value ? ' selected' : '') +
        '>' +
        esc(label) +
        '</option>',
    )
    .join('') +
  '</select>';
const input = (name, value, type = 'text', attrs = '') =>
  '<input name="' + name + '" type="' + type + '" value="' + esc(value ?? '') + '" ' + attrs + '>';
const field = (text, control) => '<label class="bs-field"><span>' + text + '</span>' + control + '</label>';
const names = (record) => Object.entries(record).map(([id, r]) => [id, r.name]);
function panel(kind, text, choices, id, contents) {
  return (
    '<fieldset class="kit-record" data-record="' +
    kind +
    '"><legend>' +
    text +
    '</legend>' +
    select('id', choices, id, 'aria-label="' + text + '" data-record-select="' + kind + '"') +
    contents +
    '<button type="button" data-action="apply-record" data-id="' +
    kind +
    '">Apply ' +
    kind +
    '</button><small role="status"></small></fieldset>'
  );
}
export function recordEditors(project, map, selected = {}) {
  const items = { ...lifeItems, ...project.lifeKit?.items };
  const recipes = { ...lifeRecipes, ...project.lifeKit?.recipes };
  const stock = { ...starterStock, ...project.lifeKit?.stock };
  const templates = worldTemplates(project);
  const t =
    templates.find((t) => t.id === selected.template) ||
    templates.find((t) => t.mapId === map.id) ||
    templates[0];
  const item = items[selected.item] || items['watering-can'];
  const key = Object.hasOwn(lifeStations, selected.facility) ? selected.facility : 'workshop';
  const site = map.lifeStations?.[key];
  const point = site ?? lifeLayouts[map.id]?.[key] ?? map.player;
  const rKey = Object.hasOwn(recipes, selected.recipe) ? selected.recipe : 'chair',
    recipe = recipes[rKey];
  return (
    panel(
      'template',
      'World template',
      templates.map((t) => [t.id, t.name]),
      t.id,
      field('Town name', input('name', t.name)) +
        field('Arrival description', input('description', t.description)) +
        field(
          'Arrival point',
          select(
            'startId',
            [
              ['', 'Map arrival'],
              ...(project.maps.find((m) => m.id === t.mapId)?.testStarts || []).map((s) => [s.id, s.name]),
            ],
            t.startId || '',
          ),
        ),
    ) +
    panel(
      'item',
      'Item definition',
      names(items),
      item.id,
      field('Name', input('name', item.name)) +
        field('Pocket icon', input('icon', item.icon)) +
        field('Price in coins', input('price', item.price, 'number', 'min="1" step="1"')) +
        field('Market opening stock', input('stock', stock[item.id] ?? 0, 'number', 'min="0" step="1"')) +
        (item.durability
          ? field('Uses before breaking', input('durability', item.durability, 'number', 'min="1" step="1"'))
          : '') +
        (item.appearanceAssetId
          ? '<button type="button" data-action="asset" data-id="' +
            esc(item.appearanceAssetId) +
            '">View appearance</button>'
          : ''),
    ) +
    panel(
      'recipe',
      'Recipe',
      names(recipes),
      rKey,
      field('Recipe name', input('name', recipe.name)) +
        field(
          'Ingredients (item ID × count, one per line)',
          '<textarea name="ingredients">' +
            esc(
              Object.entries(recipe.inputs)
                .map(([k, n]) => k + ' × ' + n)
                .join('\n'),
            ) +
            '</textarea>',
        ) +
        field('Makes', select('output', names(items), recipe.output)) +
        field(
          'Station',
          select(
            'station',
            [
              ['workshop', 'Joiner’s bench'],
              ['kitchen', 'Soup stove'],
            ],
            recipe.station,
          ),
        ),
    ) +
    panel(
      'facility',
      'Facility',
      Object.entries(lifeStations),
      key,
      field(
        'Position source',
        select(
          'mode',
          [
            ['auto', 'Template layout'],
            ['point', 'Coordinates'],
            ['prop', 'Placed object'],
          ],
          site?.placementId ? 'prop' : site ? 'point' : 'auto',
        ),
      ) +
        field('X · m', input('x', point.x, 'number', 'step="0.1"')) +
        field('Z · m', input('z', point.z, 'number', 'step="0.1"')) +
        field(
          'Placed object',
          select(
            'placement',
            map.placements.map((p) => [p.id, p.id]),
            point.placementId || '',
          ),
        ),
    )
  );
}

export function applyRecord(project, map, panel) {
  const get = (name) => panel.querySelector('[name="' + name + '"]')?.value;
  const id = get('id');
  const kind = panel.dataset.record;
  if (kind === 'template') {
    project.templates ??= worldTemplates(project);
    Object.assign(
      project.templates.find((t) => t.id === id),
      { name: get('name').trim(), description: get('description').trim(), startId: get('startId') || null },
    );
  } else if (kind === 'item') {
    const kit = (project.lifeKit ??= {});
    const item = ((kit.items ??= {})[id] ??= structuredClone(lifeItems[id]));
    Object.assign(item, { name: get('name').trim(), icon: get('icon').trim(), price: Number(get('price')) });
    if (item.durability) item.durability = Number(get('durability'));
    (kit.stock ??= {})[id] = Number(get('stock'));
  } else if (kind === 'recipe') {
    const inputs = {};
    for (const line of get('ingredients').trim().split('\n')) {
      const match = line.trim().match(/^([A-Za-z0-9._-]+)\s*[×*]\s*(\d+)$/);
      if (!match || Object.hasOwn(inputs, match[1]))
        throw Error('Enter one item ID and quantity per line, such as wood × 2.');
      inputs[match[1]] = Number(match[2]);
    }
    const kit = (project.lifeKit ??= {});
    (kit.recipes ??= {})[id] = {
      name: get('name').trim(),
      station: get('station'),
      output: get('output'),
      inputs,
    };
  } else if (kind === 'facility') {
    const sites = (map.lifeStations ??= {});
    if (get('mode') === 'auto') delete sites[id];
    else if (get('mode') === 'prop') sites[id] = { placementId: get('placement') };
    else sites[id] = { x: Number(get('x')), z: Number(get('z')) };
  }
}
