import { applyRecord } from './kit-records.js';
import { applyKit, gameKits } from './game-kits.js';
import { townSites } from '../content/town-kit.js';
import { defaultMap, validateProject, usages } from '../content/index.js';
import { shorelineChecks } from '../content/shoreline-checks.js';
import { reachesWater } from '../content/terrain.js';
import { appearanceModel, appearanceFields } from '../content/appearance.js';
import { appearanceControls, retainCompatibleAppearance } from './appearance.js';
import { drawMap, mapViewport, wireMap, PLAYER } from './map-view.js';
import { OCEAN, featureNames, featureMeasure, metres, newFeature } from './terrain.js';
import { esc, glyph, icon } from './symbols.js';

const clone = structuredClone;
const find = (items, id) => items.find((item) => item.id === id);
const objectsOf = (map) => [...(map?.placements || []), ...(map?.spawns || [])];
const featuresOf = (map) =>
  Array.isArray(map?.terrain?.features) ? map.terrain.features.filter((f) => f?.id) : [];
const startsOf = (map) => (Array.isArray(map?.testStarts) ? map.testStarts : []);
const defaultSelection = (map) => startsOf(map)[0]?.id || (map?.terrain ? OCEAN : objectsOf(map)[0]?.id);
const modes = {
  maps: ['map', 'Maps'],
  characters: ['people', 'Characters'],
  assets: ['box', 'Assets'],
  kits: ['can', 'Game kits'],
};
const defaultCamera = () => ({
  cx: 0,
  cz: 0,
  zoom: 1,
  tool: 'select',
  overlays: { footprints: false, facing: false, spawns: true, targets: true },
});
function button(action, label, symbol, attrs = '') {
  return (
    '<button type="button" data-action="' +
    action +
    '" ' +
    attrs +
    '>' +
    (symbol ? icon(symbol) : '') +
    esc(label) +
    '</button>'
  );
}
function tool(action, label, symbol, active = false, attrs = '') {
  return (
    '<button type="button" class="bs-tool ' +
    (active ? 'active' : '') +
    '" data-action="' +
    action +
    '" title="' +
    esc(label) +
    '" aria-label="' +
    esc(label) +
    '" ' +
    attrs +
    '>' +
    icon(symbol) +
    '</button>'
  );
}
function row(action, id, name, meta, symbol, active = false) {
  return (
    '<button class="bs-row ' +
    (active ? 'selected' : '') +
    '" data-action="' +
    action +
    '" data-id="' +
    esc(id) +
    '" aria-current="' +
    active +
    '"><span class="bs-small-symbol">' +
    icon(symbol) +
    '</span><span><strong>' +
    esc(name) +
    '</strong><small>' +
    esc(meta) +
    '</small></span></button>'
  );
}
function section(label, body, action = '') {
  return (
    '<section class="bs-section"><header><h3>' +
    esc(label) +
    '</h3>' +
    action +
    '</header>' +
    body +
    '</section>'
  );
}
function input(label, key, value, type = 'text', extra = '') {
  return (
    '<label class="bs-field"><span>' +
    esc(label) +
    '</span><input data-field="' +
    key +
    '" type="' +
    type +
    '" value="' +
    esc(value) +
    '" ' +
    extra +
    '></label>'
  );
}
function optionList(items, current) {
  const opts = items.map(
    (item) =>
      '<option value="' +
      esc(item.id) +
      '" ' +
      (item.id === current ? 'selected' : '') +
      '>' +
      esc(item.name) +
      '</option>',
  );
  if (!items.some((i) => i.id === current))
    opts.unshift('<option selected value="' + esc(current) + '">' + esc(current) + ' (missing)</option>');
  return opts.join('');
}

export function mountBackstage(root, { project, diagnostics = [], revision, save, onPlay, state = {} }) {
  const s = state;
  // A running instance may outlive an edit from another authoring window.
  const clean = !s.base || JSON.stringify(s.base) === JSON.stringify(s.draft);
  if (clean && s.revision !== revision) {
    s.base = clone(project);
    s.draft = clone(project);
    s.history = [];
    s.future = [];
  }
  if (clean) s.revision = revision;
  s.base ??= clone(project);
  s.draft ??= clone(project);
  s.history ??= [];
  s.future ??= [];
  s.tab ??= 'maps';
  s.mapId ??= defaultMap(project)?.id;
  s.selectedId ??= defaultSelection(find(project.maps, s.mapId));
  s.characterId ??= project.characters[0]?.id;
  s.assetId ??= project.assets[0]?.id;
  if (!find(s.draft.maps, s.mapId)) s.mapId = s.draft.maps[0]?.id;
  if (!find(s.draft.characters, s.characterId)) s.characterId = s.draft.characters[0]?.id;
  if (!find(s.draft.assets, s.assetId)) s.assetId = s.draft.assets[0]?.id;
  const currentMap = find(s.draft.maps, s.mapId);
  if (
    s.selectedId !== PLAYER &&
    !(currentMap?.terrain && s.selectedId === OCEAN) &&
    ![...objectsOf(currentMap), ...featuresOf(currentMap), ...startsOf(currentMap)].some(
      (p) => p.id === s.selectedId,
    )
  )
    s.selectedId = defaultSelection(currentMap);
  s.view ??= defaultCamera();
  s.search ??= '';
  let previewCleanup,
    epoch = 0,
    closed = false,
    modal = '',
    menu = '',
    notice = '',
    busy = false;
  let activeEdit = null;
  const map = () => find(s.draft.maps, s.mapId);
  const character = () => find(s.draft.characters, s.characterId);
  const asset = (id) => find(s.draft.assets, id);
  const items = () => [...objectsOf(map()), ...featuresOf(map()), ...startsOf(map())];
  const selected = () => {
    if (s.selectedId === PLAYER) return map()?.player;
    if (s.selectedId === OCEAN) return map()?.terrain;
    return find(items(), s.selectedId);
  };
  function appearanceTarget() {
    if (s.tab === 'assets') {
      const record = asset(s.assetId);
      return { asset: record, record };
    }
    const record = s.tab === 'characters' ? character() : selected();
    const parent = record.characterId && find(s.draft.characters, record.characterId);
    return {
      asset: asset(parent?.appearanceAssetId || record.appearanceAssetId || record.assetId),
      record,
      appearance: { ...parent?.appearance, ...record.appearance },
    };
  }
  const label = (p) =>
    p.characterId ? find(s.draft.characters, p.characterId)?.name : asset(p.assetId)?.name;
  const dirty = () => JSON.stringify(s.base) !== JSON.stringify(s.draft);
  const snap = () => ({ project: clone(s.draft), mapId: s.mapId, selected: s.selectedId });
  const remember = (snapshot = snap()) => {
    s.history.push(snapshot);
    if (s.history.length > 100) s.history.shift();
    s.future = [];
    notice = '';
  };
  const edit = (fn) => {
    remember();
    fn();
    render();
  };
  const backForward = (forward) => {
    const from = forward ? s.future : s.history,
      to = forward ? s.history : s.future;
    if (!from.length) return;
    to.push(snap());
    const old = from.pop();
    s.draft = old.project;
    s.mapId = old.mapId || s.mapId;
    s.selectedId = old.selected;
    if (!selected()) s.selectedId = items()[0]?.id;
    notice = '';
    render();
  };
  function title(name, id, symbol) {
    return (
      '<div class="bs-title"><span class="bs-token">' +
      icon(symbol, 24) +
      '</span><div><h2>' +
      esc(name) +
      '</h2><code>' +
      esc(id) +
      '</code></div></div>'
    );
  }
  function ref(action, id, name, symbol, detail = '', attrs = '') {
    return (
      '<button class="bs-ref" data-action="' +
      action +
      '" data-id="' +
      esc(id) +
      '" ' + attrs + '>' +
      icon(symbol) +
      '<span><strong>' +
      esc(name) +
      '</strong>' +
      (detail ? '<small>' + esc(detail) + '</small>' : '') +
      '</span>' +
      icon('arrow', 14) +
      '</button>'
    );
  }
  function recordUsage(id, mapId) {
    const refs = usages(s.draft, id, mapId);
    if (!refs.length) return '<p class="bs-muted">No references in this project.</p>';
    return refs
      .map((u) => {
        if (u.kind === 'character')
          return ref(
            'character',
            u.characterId,
            find(s.draft.characters, u.characterId)?.name || u.characterId,
            'people',
            'Appearance',
          );
        const parent = find(s.draft.maps, u.mapId);
        const placement = find([...(parent?.placements || []), ...(parent?.spawns || [])], u.placementId);
        return (
          '<button class="bs-ref" data-action="usage" data-map="' +
          esc(u.mapId) +
          '" data-id="' +
          esc(u.kind === 'player' ? PLAYER : u.placementId || '') +
          '">' +
          icon('pin') +
          '<span><strong>' +
          esc(placement?.id || u.label || u.mapId) +
          '</strong><small>' +
          esc(parent?.name || u.mapId) +
          '</small></span>' +
          icon('arrow', 14) +
          '</button>'
        );
      })
      .join('');
  }
  function placeableAssets() {
    const actorAndToolIds = new Set(s.draft.characters.map((c) => c.appearanceAssetId));
    for (const m of s.draft.maps) {
      actorAndToolIds.add(m.player.assetId);
      for (const spawn of m.spawns) actorAndToolIds.add(spawn.toolAssetId);
    }
    return s.draft.assets.filter(
      (a) =>
        !actorAndToolIds.has(a.id) || s.draft.maps.some((m) => m.placements.some((p) => p.assetId === a.id)),
    );
  }
  function terrainSidebar(m) {
    if (!m.terrain)
      return section(
        'Terrain',
        button('create-terrain', 'Create island terrain', 'ocean', 'class="bs-wide"'),
      );
    const ocean = row('select', OCEAN, 'Ocean', metres(m.terrain.seaLevel), 'ocean', s.selectedId === OCEAN);
    const features = featuresOf(m)
      .map((f) => row('select', f.id, f.name, featureNames[f.kind], f.kind, s.selectedId === f.id))
      .join('');
    const add = button(
      'terrain-catalog',
      'Add feature',
      'plus',
      `class="bs-add-feature" aria-label="Add terrain feature" aria-expanded="${menu === 'terrain-catalog'}"`,
    );
    const catalog =
      menu === 'terrain-catalog'
        ? '<div class="bs-feature-catalog">' +
          Object.entries(featureNames)
            .map(([kind, name]) => button('add-feature', name, kind, `data-id="${kind}"`))
            .join('') +
          '</div>'
        : '';
    return section('Terrain', catalog + '<div class="bs-feature-rows">' + ocean + features + '</div>', add);
  }
  function shorelineReport(m) {
    const features = featuresOf(m);
    if (!features.some((f) => reachesWater(f, m.terrain))) return '';
    const issues = shorelineChecks(m);
    if (!issues.length) return section('Shoreline checks', '<p class="bs-muted">No shoreline issues found.</p>');
    return section('Shoreline checks', issues.map(({ featureId, riverId, side, x, z }) => {
      const name = find(features, featureId)?.name || featureId;
      const detail = riverId
        ? (find(features, riverId)?.name || riverId) + ' covers wading ground here.'
        : 'Wading ground ends at the ' + side + ' map edge.';
      return ref('inspect-shore', featureId, name, 'pin', detail, `data-x="${x}" data-z="${z}"`);
    }).join(''));
  }
  function mapsSidebar() {
    return (
      '<aside class="bs-side">' +
      section(
        'Maps',
        s.draft.maps
          .map((r) => row('map', r.id, r.name, r.width + ' × ' + r.depth + ' m', 'map', r.id === s.mapId))
          .join(''),
        '<span class="bs-count">' + s.draft.maps.length + '</span>',
      ) +
      (items().length > 30
        ? '<label class="bs-map-search">' +
          icon('search') +
          '<input aria-label="Find on map" placeholder="Find on map" data-map-search type="search" value="' +
          esc(s.mapFilter || '') +
          '"></label>'
        : '') +
      '<div data-shoreline-report>' + shorelineReport(map()) + '</div>' +
      section(
        'Test starts',
        '<div class="bs-feature-rows">' +
          startsOf(map())
            .map((p) => row('select', p.id, p.name, 'Test start', 'pin', s.selectedId === p.id))
            .join('') +
          '</div>',
        button('add-start', 'Add', 'plus', 'aria-label="Add test start" class="bs-add-feature"'),
      ) +
      section(
        'Player',
        row('select', PLAYER, 'Starting appearance', asset(map().player.assetId)?.name || map().player.assetId,
          'people', s.selectedId === PLAYER),
      ) +
      terrainSidebar(map()) +
      section(
        'Objects',
        objectsOf(map())
          .map((p) =>
            row(
              'select',
              p.id,
              label(p) || p.id,
              p.id,
              p.characterId ? 'cat' : glyph(p.assetId),
              s.selectedId === p.id,
            ),
          )
          .join(''),
        '<span class="bs-count">' + objectsOf(map()).length + '</span>',
      ) +
      '<div class="bs-place">' +
      button(
        'catalog',
        'Place object',
        'plus',
        'class="bs-wide" aria-expanded="' + (menu === 'catalog') + '"',
      ) +
      (menu === 'catalog'
        ? '<div class="bs-catalog">' +
          placeableAssets()
            .map((a) => ref('add', a.id, a.name, glyph(a.id)))
            .join('') +
          '</div>'
        : '') +
      '</div></aside>'
    );
  }
  function stage(m) {
    const v = s.view;
    return (
      '<section class="bs-map-center"><div class="bs-stage-heading"><div class="bs-stage-title"><span class="bs-kicker">Map editor</span><h1>' +
      esc(m.name) +
      '</h1></div><div class="bs-history">' +
      historyTools() +
      '</div></div>' +
      '<div class="bs-stage"><div class="bs-map-menu">' +
      tool('pointer', 'Select and move', 'point', v.tool === 'select') +
      tool('pan', 'Pan map', 'hand', v.tool === 'pan') +
      '<i></i>' +
      button('overlays', 'Overlays', 'layers', 'aria-expanded="' + (menu === 'overlays') + '"') +
      (menu === 'overlays'
        ? '<div class="bs-overlays">' +
          Object.entries({
            footprints: 'Footprints',
            facing: 'Facing',
            spawns: 'Resident spawns',
            targets: 'Interaction targets',
          })
            .map(
              ([k, l]) =>
                '<label><input type="checkbox" data-overlay="' +
                k +
                '" ' +
                (v.overlays[k] ? 'checked' : '') +
                '>' +
                l +
                '</label>',
            )
            .join('') +
          '</div>'
        : '') +
      '</div>' +
      '<div class="bs-compass" aria-label="North"><b>N</b><i></i></div>' +
      '<svg class="bs-board ' +
      (v.tool === 'pan' ? 'pan' : '') +
      '" aria-label="Overhead view of ' +
      esc(m.name) +
      '" viewBox="' +
      mapViewport(m, v) +
      '">' +
      drawMap(m, s.draft, s.selectedId, v) +
      '</svg>' +
      '<div class="bs-map-controls">' +
      tool('minus', 'Zoom out', 'minus') +
      '<span class="bs-zoom">' +
      Math.round(v.zoom * 100) +
      '%</span>' +
      tool('plus', 'Zoom in', 'plus') +
      '<i></i>' +
      tool('fit', 'Fit map', 'fit') +
      '</div></div>' +
      '<div class="bs-stage-foot"><span>' +
      icon('map', 14) +
      esc(m.width) +
      ' × ' +
      esc(m.depth) +
      ' m</span><span>Grid · 1 m</span></div></section>'
    );
  }
  function historyTools() {
    return tool('undo', 'Undo', 'undo', false, s.history.length ? '' : 'disabled') +
      tool('redo', 'Redo', 'redo', false, s.future.length ? '' : 'disabled');
  }
  function appearanceSection(label, a, record, parent) {
    if (!a || !appearanceFields(appearanceModel(a)).length) return '';
    const orbit = '<div class="bs-preview bs-compact-preview" aria-label="3D appearance preview"></div>';
    return section(label, (record === a ? '' : orbit) + appearanceControls(a, record, parent));
  }
  function characterAssetSelect(record, key) {
    const choices = key === 'assetId' ? s.draft.assets.filter((a) =>
      a.id === record.assetId || ['villager', 'tabby'].includes(appearanceModel(a)) ||
      s.draft.characters.some((c) => c.appearanceAssetId === a.id)) : s.draft.assets;
    return '<label class="bs-field"><span>Appearance asset</span><select data-field="' + key + '">' +
      optionList(choices, record[key]) + '</select></label>';
  }
  function terrainInspector(p) {
    const terrain = map().terrain;
    const number = (label, key, value, positive = false) =>
      input(label, key, value, 'number', positive ? 'step="any" min="0.01"' : 'step="any"');
    if (p === terrain)
      return (
        '<aside class="bs-inspector"><p class="bs-kicker">Island terrain</p>' +
        '<div class="bs-title"><span class="bs-token">' +
        icon('ocean', 24) +
        '</span><h2>Ocean</h2></div>' +
        section(
          'Elevation',
          number('Sea level · m', 'seaLevel', terrain.seaLevel) +
            number('Island base height · m', 'baseHeight', terrain.baseHeight),
        ) +
        '<p class="bs-survey">Shore height above water <strong data-survey>' +
        metres(terrain.baseHeight - terrain.seaLevel) +
        '</strong></p></aside>'
      );
    const position =
      '<div class="bs-fields">' +
      number('Centre X · m', 'x', p.x) +
      number('Centre Z · m', 'z', p.z) +
      number('Width (X) · m', 'width', p.width, true) +
      number('Depth (Z) · m', 'depth', p.depth, true) +
      '</div>';
    let relief = '';
    if (p.kind === 'road') {
      relief = section(
        'Road',
        '<label class="bs-field"><span>Surface</span><select data-field="surface">' +
          optionList(
            [
              { id: 'dirt', name: 'Dirt' },
              { id: 'stone', name: 'Stone paving' },
            ],
            p.surface || 'dirt',
          ) +
          '</select></label>',
      );
    }
    if (p.kind === 'height' || p.kind === 'slope') {
      relief = number('Height offset from base · m', 'rise', p.rise);
      if (p.kind === 'slope')
        relief +=
          '<label class="bs-field"><span>Uphill direction</span><select data-field="uphill">' +
          optionList(
            ['north', 'east', 'south', 'west'].map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1) })),
            p.uphill,
          ) +
          '</select></label>';
      relief = section('Elevation', relief);
    }
    return (
      '<aside class="bs-inspector"><p class="bs-kicker">' +
      esc(featureNames[p.kind]) +
      ' inspector</p>' +
      title(p.name, p.id, p.kind) +
      '<p data-survey class="bs-survey">' +
      esc(featureMeasure(p, terrain)) +
      '</p>' +
      section('Feature', input('Name', 'name', p.name)) +
      section('Footprint', position) +
      relief +
      '<div class="bs-inspector-actions">' +
      button('focus', 'View in Play', 'play') +
      button('remove', 'Remove feature', 'trash', 'class="bs-danger"') +
      '</div></aside>'
    );
  }
  function mapInspector() {
    const p = selected();
    if (!p)
      return (
        '<aside class="bs-inspector">' +
        section('Inspector', '<p>Select a placement to edit its properties.</p>') +
        '</aside>'
      );
    if (p === map().terrain || p.kind) return terrainInspector(p);
    if (startsOf(map()).includes(p)) {
      return (
        '<aside class="bs-inspector"><p class="bs-kicker">Player test start</p>' +
        title(p.name, p.id, 'pin') +
        section(
          'Start point',
          input('Name', 'name', p.name) +
            '<div class="bs-fields">' +
            input('X · m', 'x', p.x, 'number', 'step=".1"') +
            input('Z · m', 'z', p.z, 'number', 'step=".1"') +
            '</div>' +
            input('Heading · degrees', 'rotation', p.rotation, 'number', 'step="5"'),
        ) +
        '<div class="bs-inspector-actions">' +
        button('focus', 'Play from here', 'play') +
        button('build-here', 'Place object here', 'plus') +
        button('remove', 'Remove start', 'trash', 'class="bs-danger"') +
        '</div>' +
        (menu === 'start-catalog'
          ? '<div class="bs-catalog">' +
            placeableAssets()
              .map((a) => ref('add', a.id, a.name, glyph(a.id)))
              .join('') +
            '</div>'
          : '') +
        '</aside>'
      );
    }
    const c = p.characterId && find(s.draft.characters, p.characterId),
      a = asset(p.assetId),
      isPlayer = p === map().player;
    let props =
      '<div class="bs-fields">' +
      input('X · m', 'x', p.x, 'number', 'step="0.1"') +
      input('Z · m', 'z', p.z, 'number', 'step="0.1"') +
      '</div>' +
      input('Rotation · degrees', 'rotation', p.rotation, 'number', 'step="5"');
    if ('wet' in p)
      props +=
        '<label class="bs-check"><input data-field="wet" type="checkbox" ' +
        (p.wet ? 'checked' : '') +
        '>Starts wet</label>';
    const targetId = p.assignment?.targetId ?? p.targetId ?? '';
    const related = p.characterId
      ? section(
          'Character',
          ref('character', p.characterId, c?.name || p.characterId, 'cat', p.characterId),
        ) +
        section(
          'Activity target',
          (targetId
            ? ref(
                'select',
                targetId,
                label(find(map().placements, targetId) || {}) || targetId,
                'flower',
                targetId,
              )
            : '') +
            '<label class="bs-field"><span>Assigned action</span><input data-spawn="type" value="' +
            esc(p.assignment?.type ?? (targetId ? 'water' : '')) +
            '"></label><label class="bs-field"><span>Target ID</span><input data-spawn="target" value="' +
            esc(targetId) +
            '"></label>',
        ) +
        section(
          'Equipment',
          (p.toolAssetId
            ? ref('asset', p.toolAssetId, asset(p.toolAssetId)?.name || p.toolAssetId, 'can')
            : '') +
            '<label class="bs-field"><span>Item IDs, separated by commas</span><input data-spawn="equipment" value="' +
            esc(
              (p.equipment ?? (p.toolAssetId ? [p.toolAssetId] : []))
                .map((e) => (typeof e === 'string' ? e : e.definitionId))
                .join(', '),
            ) +
            '"></label>',
        )
      : section('Asset', ref('asset', p.assetId, a?.name || p.assetId, glyph(p.assetId), p.assetId));
    return (
      '<aside class="bs-inspector"><p class="bs-kicker">Inspector</p>' +
      title(
        isPlayer ? 'Player' : label(p) || p.id,
        isPlayer ? map().name : p.id,
        isPlayer ? 'people' : p.characterId ? 'cat' : glyph(p.assetId),
      ) +
      '<span class="bs-type">' +
      esc(isPlayer ? 'Player start' : p.characterId ? 'Resident spawn' : 'Object placement') +
      '</span>' +
      section('Transform', props) +
      (isPlayer ? characterAssetSelect(p, 'assetId') : '') +
      appearanceSection(isPlayer ? 'Player appearance' : c ? 'Resident appearance' : 'Placement appearance',
        c ? asset(c.appearanceAssetId) : a, p, c) +
      related +
      (p.assetId === 'flower-bed'
        ? section(
            'Water flowers',
            '<p>Equip a watering can and stand beside dry soil. The can tips and releases droplets until the soil darkens.</p>' +
              ref('asset', 'watering-can', 'Watering can', 'can') +
              ref('asset', 'flower-bed', 'Dry and watered bed', 'flower'),
          )
        : '') +
      (p.assetId === 'flower-bed' ? section('Tended by', recordUsage(p.id, s.mapId)) : '') +
      '<div class="bs-inspector-actions">' +
      button('focus', 'View in Play', 'play') +
      (isPlayer ? '' : button('remove', 'Remove placement', 'trash', 'class="bs-danger"')) +
      '</div></aside>'
    );
  }
  function recordsSidebar(kind, rows, selectedId) {
    const char = kind === 'character';
    const query = char ? s.search.toLowerCase().trim() : '';
    const matches = rows.filter((r) => (r.name + ' ' + r.id).toLowerCase().includes(query));
    return (
      '<aside class="bs-side">' +
      section(
        char ? 'Characters' : 'Asset catalog',
        (char
          ? '<label class="bs-search">' +
            icon('search') +
            '<input type="search" aria-label="Search characters" placeholder="Find character…" value="' +
            esc(s.search) +
            '"></label>'
          : '') +
          '<div class="bs-record-rows">' +
          matches
            .map((r) => row(kind, r.id, r.name, r.id, char ? 'cat' : glyph(r.id), selectedId === r.id))
            .join('') +
          (matches.length ? '' : '<p class="bs-muted">No matching records.</p>') +
          '</div>',
        '<span class="bs-count">' + rows.length + '</span>',
      ) +
      '</aside>'
    );
  }
  function charContent(c) {
    const appearance = asset(c.appearanceAssetId);
    const html =
      '<div class="bs-form">' +
      title(c.name, c.id, 'cat') +
      input('Display name', 'name', c.name) +
      '<label class="bs-field"><span>Short description</span><textarea data-field="description" rows="3">' +
      esc(c.description) +
      '</textarea></label>' +
      '<label class="bs-field"><span>Dialogue · one line per turn</span><textarea data-field="dialogue" rows="4" placeholder="Use the usual town greeting">' +
      esc((c.dialogue || []).join('\n')) +
      '</textarea></label>' +
      characterAssetSelect(c, 'appearanceAssetId') +
      '<label class="bs-field"><span>Default controller</span><select data-field="controllerId">' +
      optionList(
        [
          { id: 'gardening', name: 'Gardening' },
          { id: 'wait-after-talk', name: 'Wait after conversation' },
        ],
        c.controllerId,
      ) +
      '</select></label></div>';
    return (
      recordsSidebar('character', s.draft.characters, c.id) +
      '<section class="bs-detail"><div class="bs-stage-heading"><div><span class="bs-kicker">Characters</span><h1>Character record</h1></div><div class="bs-history">' + historyTools() + '</div></div>' +
      html +
      '</section>' +
      '<aside class="bs-inspector">' +
      appearanceSection('Character appearance', appearance, c) +
      section(
        'Appearance',
        ref(
          'asset',
          c.appearanceAssetId,
          appearance?.name || c.appearanceAssetId,
          'box',
          c.appearanceAssetId,
        ),
      ) +
      section('Placed in', recordUsage(c.id)) +
      '</aside>'
    );
  }
  function assetContent(a) {
    return (
      recordsSidebar('asset', s.draft.assets, a.id) +
      '<section class="bs-map-center"><div class="bs-stage-heading"><div><span class="bs-kicker">Asset preview</span><h1>' +
      esc(a.name) +
      '</h1></div><div class="bs-history">' + historyTools() +
      '</div></div><div class="bs-preview" aria-label="3D asset preview"></div></section>' +
      '<aside class="bs-inspector"><p class="bs-kicker">Asset inspector</p>' +
      title(a.name, a.id, glyph(a.id)) +
      appearanceSection('Asset appearance defaults', a, a) +
      section(
        'Resource',
        '<dl><dt>Type</dt><dd>' +
          esc(a.type) +
          '</dd><dt>Source path</dt><dd><code>' +
          esc(a.source) +
          '</code></dd><dt>Provenance</dt><dd>' +
          esc(a.provenance || 'Unrecorded') +
          '</dd></dl>',
      ) +
      section('Used by', recordUsage(a.id)) +
      '</aside>'
    );
  }
  function status() {
    const d = dirty();
    return (
      '<span class="bs-status ' +
      (d ? 'dirty' : '') +
      '"><i></i>' +
      (d ? 'Unsaved changes' : 'Saved to project') +
      '</span>' +
      button('save', busy ? 'Saving…' : 'Save changes', 'save', busy || !d ? 'disabled' : '') +
      button('play', 'Play this map', 'play', 'class="bs-primary"')
    );
  }
  function updateStatus() {
    if (!notice && !diagnostics.length) root.querySelector('.bs-alert')?.remove();
    root.querySelector('.bs-actions').innerHTML = status();
    root.querySelector('[data-action="undo"]')?.toggleAttribute('disabled', !s.history.length);
    root.querySelector('[data-action="redo"]')?.toggleAttribute('disabled', !s.future.length);
  }
  function render() {
    if (closed) return;
    const side = root.querySelector('.bs-side');
    const sideScroll = side?.scrollTop || 0;
    const generation = ++epoch;
    previewCleanup?.();
    previewCleanup = null;
    activeEdit = null;
    const m = map(),
      c = character(),
      a = asset(s.assetId);
    const missing = diagnostics.map((d) => (typeof d === 'string' ? d : d.owner + ' · ' + d.message));
    if (notice) missing.unshift(notice);
    root.innerHTML =
      '<div class="bs"><div class="bs-command"><nav aria-label="Backstage tools">' +
      Object.entries(modes)
        .map(([k, [symbol, text]]) =>
          button(
            'tab',
            text,
            symbol,
            'data-id="' +
              k +
              '" class="' +
              (s.tab === k ? 'active' : '') +
              '" aria-current="' +
              (s.tab === k ? 'page' : 'false') +
              '"',
          ),
        )
        .join('') +
      '</nav><div class="bs-actions">' +
      status() +
      '</div></div>' +
      (missing.length ? '<div class="bs-alert" role="status">' + esc(missing.join(' • ')) + '</div>' : '') +
      '<div class="bs-layout" ' +
      (busy ? 'inert' : '') +
      '>' +
      (s.tab === 'maps' && m
        ? mapsSidebar() + stage(m) + mapInspector()
        : s.tab === 'characters' && c
          ? charContent(c)
          : s.tab === 'assets' && a
            ? assetContent(a)
            : s.tab === 'kits'
              ? gameKits(s.draft, m, s.kitSelection)
              : '<p class="bs-muted">Record unavailable.</p>') +
      '</div>' +
      (modal
        ? '<div class="bs-shade"><section class="bs-dialog" role="dialog" aria-modal="true" aria-label="Launch saved map"><span class="bs-kicker">Unsaved changes</span><h2>Play the saved map?</h2><p>Play opens the saved version of ' +
          esc(m.name) +
          '. Your pending edits will be here when you return.</p><div>' +
          button('cancel', 'Keep editing') +
          button('launch', 'Play saved map', 'play', 'class="bs-primary"') +
          '</div></section></div>'
        : '') +
      '</div>';
    if (s.tab === 'maps' && m) {
      root.querySelector('.bs-side').scrollTop = sideScroll;
      filterMapList();
      wireMap(root.querySelector('.bs-board'), {
        map: m,
        project: s.draft,
        view: s.view,
        select: (id) => act('select', id),
        move: (id, pos) =>
          edit(() => {
            s.selectedId = id;
            Object.assign(selected(), pos);
          }),
        redraw: render,
      });
    }
    const container = root.querySelector('.bs-preview');
    if (container) {
      const target = appearanceTarget();
      import('../client/preview.js')
        .then(async ({ mountPreview }) => {
          if (generation !== epoch || closed) return;
          const initial = target.record.appearance;
          const clean = await mountPreview(container, {
            asset: target.asset, appearance: appearanceTarget().appearance, compact: s.tab !== 'assets',
          });
          if (generation !== epoch || closed) clean?.();
          else {
            previewCleanup = clean;
            if (initial !== target.record.appearance) await clean.setAppearance(appearanceTarget().appearance);
          }
        })
        .catch((error) => {
          if (generation === epoch && !closed)
            container.textContent = 'Could not preview ' + target.asset.id + '. ' + error.message;
        });
    }
    if (modal) root.querySelector('[data-action="cancel"]').focus();
  }
  function launchSaved(id) {
    if (startsOf(find(s.base.maps, s.mapId)).some((p) => p.id === id)) onPlay(s.mapId, undefined, id);
    else onPlay(s.mapId, id);
  }
  function goPlay(id) {
    if (!map()) return;
    const savedMap = find(s.base.maps, s.mapId);
    if (
      id &&
      ![...objectsOf(savedMap), ...featuresOf(savedMap), ...startsOf(savedMap)].some((p) => p.id === id)
    ) {
      notice = 'Save this map item to view it in Play.';
      render();
      return;
    }
    if (dirty()) {
      modal = id || '@map';
      menu = '';
      render();
    } else launchSaved(id);
  }
  function focusObject(mapId, id, frame = false) {
    s.tab = 'maps';
    s.mapFilter = '';
    s.mapId = mapId;
    s.selectedId = id || undefined;
    s.view = defaultCamera();
    const p = selected();
    if (p && p.characterId) s.view.overlays.spawns = true;
    if (frame && p && map().width > 40)
      Object.assign(s.view, { cx: p.x, cz: p.z, zoom: Math.min(5, map().width / 26) });
    render();
  }
  function nextId(prefix) {
    let serial = 1,
      id;
    do {
      id = prefix + '-' + String(serial++).padStart(2, '0');
    } while (find(items(), id));
    return id;
  }
  async function act(action, id, el) {
    const m = map();
    if (busy) return;
    if (!['catalog', 'terrain-catalog', 'overlays'].includes(action)) menu = '';
    switch (action) {
      case 'apply-record': {
        const panel = el.closest('[data-record]');
        try {
          const copy = clone(s.draft);
          applyRecord(copy, find(copy.maps,m.id), panel);
          const issues = validateProject(copy);
          if (issues.length) throw Error(issues.map(i=>i.owner + ' · ' + i.message).join(' / '));
          edit(() => { s.draft = copy; });
        } catch (error) { panel.querySelector('[role="status"]').textContent = error.message; }
        return;
      }
      case 'apply-kit': {
        const area = root.querySelector('[data-kit="' + id + '"]');
        try {
          const value = JSON.parse(area.value);
          const copy = clone(s.draft);
          applyKit(copy, find(copy.maps, m.id), id, value);
          const errors = validateProject(copy);
          if (errors.length) throw Error(errors.map((e) => e.owner + ' · ' + e.message).join(' / '));
          edit(() => {
            s.draft = copy;
          });
        } catch (err) {
          area.setCustomValidity(err.message);
          area.reportValidity();
        }
        return;
      }
      case 'tab':
        s.tab = id;
        break;
      case 'map':
        focusObject(id, defaultSelection(find(s.draft.maps, id)));
        return;
      case 'select':
        s.selectedId = id;
        if (selected()?.characterId || id === PLAYER) s.view.overlays.spawns = true;
        if (selected()?.x != null && s.view.zoom > 1) {
          const p = selected(),
            v = s.view;
          if (
            Math.abs(p.x - v.cx) > (m.width + 4) / (2 * v.zoom) ||
            Math.abs(p.z - v.cz) > (m.depth + 4) / (2 * v.zoom)
          ) {
            v.cx = p.x;
            v.cz = p.z;
          }
        }
        break;
      case 'inspect-shore':
        s.selectedId = id;
        s.mapFilter = '';
        Object.assign(s.view, {
          cx: Number(el.dataset.x), cz: Number(el.dataset.z), zoom: Math.min(5, Math.max(1, m.width / 23)),
        });
        break;
      case 'character':
        if (!find(s.draft.characters, id)) {
          notice = 'Missing character reference: ' + id;
          break;
        }
        s.tab = 'characters';
        s.characterId = id;
        break;
      case 'asset':
        if (!asset(id)) {
          notice = 'Missing asset reference: ' + id;
          break;
        }
        s.tab = 'assets';
        s.assetId = id;
        break;
      case 'usage':
        focusObject(el.dataset.map, id, true);
        return;
      case 'catalog':
      case 'terrain-catalog':
      case 'overlays':
        menu = menu === action ? '' : action;
        break;
      case 'create-terrain':
        edit(() => {
          const id = nextId('road');
          m.terrain = {
            baseHeight: 1.2,
            seaLevel: 0,
            features: [
              {
                id,
                name: 'Plaza road',
                kind: 'road',
                x: 0,
                z: Math.min(2, Math.max(0, m.depth / 2 - 1.4)),
                width: m.width,
                depth: Math.min(m.depth, 2.8),
              },
            ],
          };
          s.selectedId = OCEAN;
        });
        return;
      case 'build-here': {
        const point = selected();
        Object.assign(s.view, { cx: point.x, cz: point.z, zoom: Math.min(5, Math.max(1, m.width / 23)) });
        menu = 'start-catalog';
        break;
      }
      case 'add-start':
        edit(() => {
          const p = {
            id: nextId('start'),
            name: 'New test start',
            x: Math.round(s.view.cx),
            z: Math.round(s.view.cz),
            rotation: 0,
          };
          (m.testStarts ??= []).push(p);
          s.mapFilter = '';
          s.selectedId = p.id;
        });
        return;
      case 'add-feature':
        if (!m.terrain || !Object.hasOwn(featureNames, id)) return;
        edit(() => {
          s.mapFilter = '';
          const feature = newFeature(m, nextId(id), id, s.view);
          m.terrain.features.push(feature);
          s.selectedId = feature.id;
        });
        return;
      case 'add': {
        let i = 1,
          key;
        do {
          key = id + '-' + String(i++).padStart(2, '0');
        } while (find(items(), key));
        const start = startsOf(m).find((p) => p.id === s.selectedId);
        const original =
          start ||
          (m.width > 40 ? { x: s.view.cx, z: s.view.cz } : m.placements.findLast((p) => p.assetId === id));
        const x = Math.max(-m.width / 2 + 1, Math.min(m.width / 2 - 1, (original?.x || 0) + 3 + i * 0.35));
        const z = Math.max(-m.depth / 2 + 1, Math.min(m.depth / 2 - 1, (original?.z || 0) - 1));
        edit(() => {
          s.mapFilter = '';
          m.placements.push({
            id: key,
            assetId: id,
            x: Math.round(x * 10) / 10,
            z,
            rotation: 0,
            ...(id === 'flower-bed' ? { wet: false } : {}),
          });
          s.selectedId = key;
        });
        return;
      }
      case 'remove':
        edit(() => {
          const p = selected();
          const list = startsOf(m).includes(p)
              ? m.testStarts
              : p?.kind
                ? m.terrain.features
                : p?.characterId
                  ? m.spawns
                  : m.placements,
            idx = list.findIndex((p) => p.id === s.selectedId);
          if (idx >= 0) list.splice(idx, 1);
          s.selectedId = items()[0]?.id;
        });
        return;
      case 'undo':
        backForward(false);
        return;
      case 'redo':
        backForward(true);
        return;
      case 'pointer':
      case 'pan':
        s.view.tool = action === 'pan' ? 'pan' : 'select';
        break;
      case 'minus':
      case 'plus':
        s.view.zoom = Math.max(0.5, Math.min(5, s.view.zoom * (action === 'plus' ? 1.25 : 0.8)));
        break;
      case 'fit':
        Object.assign(s.view, { cx: 0, cz: 0, zoom: 1 });
        break;
      case 'save': {
        if (!dirty()) return;
        const problems = validateProject(s.draft);
        if (problems.length) {
          notice = problems.map((p) => p.owner + ' · ' + p.message).join(' • ');
          break;
        }
        busy = true;
        render();
        const writing = clone(s.draft);
        try {
          const result = await save(writing, s.revision);
          s.base = writing;
          s.revision = result?.revision;
          diagnostics = result?.diagnostics || [];
          notice = '';
        } catch (error) {
          notice = [error.message, ...(error.diagnostics || []).map((d) => d.owner + ' · ' + d.message)].join(
            ' • ',
          );
        } finally {
          busy = false;
        }
        break;
      }
      case 'play':
        goPlay();
        return;
      case 'focus':
        goPlay(s.selectedId === PLAYER ? undefined : s.selectedId);
        return;
      case 'launch': {
        const focus = modal === '@map' ? undefined : modal;
        modal = '';
        launchSaved(focus);
        return;
      }
      case 'cancel':
        modal = '';
        break;
      default:
        return;
    }
    render();
  }
  function change(e) {
    if (busy) return;
    const t = e.target;
    if (t.dataset.appearance) {
      if (e.type !== 'change') return;
      const { record } = appearanceTarget();
      const key = t.dataset.appearance;
      if ((record.appearance?.[key] ?? '') === t.value) return;
      remember();
      const next = { ...record.appearance };
      if (t.value) next[key] = t.value;
      else delete next[key];
      if (Object.keys(next).length) record.appearance = next;
      else delete record.appearance;
      const swatch = t.closest('label').querySelector('i');
      swatch.style.backgroundColor = t.selectedOptions[0].dataset.color;
      swatch.hidden = !swatch.style.backgroundColor;
      updateStatus();
      if (s.tab === 'maps')
        root.querySelector('.bs-board').innerHTML = drawMap(map(), s.draft, s.selectedId, s.view);
      const container = root.querySelector('.bs-preview');
      previewCleanup?.setAppearance(appearanceTarget().appearance).catch((error) => {
        if (container.isConnected) container.textContent = 'Could not preview this appearance. ' + error.message;
      });
      return;
    }
    if (t.dataset.spawn) {
      if (e.type !== 'change') return;
      const spawn = selected();
      edit(() => {
        if (t.dataset.spawn === 'equipment') {
          spawn.equipment = t.value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          delete spawn.toolAssetId;
        } else {
          const type = root.querySelector('[data-spawn="type"]').value.trim();
          const targetId = root.querySelector('[data-spawn="target"]').value.trim();
          spawn.assignment = type ? { type, targetId } : null;
          delete spawn.targetId;
        }
      });
      return;
    }
    if (t.matches('[data-kit]')) {
      t.setCustomValidity('');
      return;
    }
    if (t.dataset.recordSelect) {
      (s.kitSelection ??= {})[t.dataset.recordSelect] = t.value;
      render(); return;
    }
    if (t.matches('[data-kit-map]')) {
      if (s.mapId !== t.value) {
        s.mapId = t.value;
        render();
      }
      return;
    }
    if (t.dataset.site && t.dataset.coordinate) {
      if (e.type !== 'change' || !Number.isFinite(t.valueAsNumber)) return;
      edit(() => {
        const sites = townSites(map());
        sites[t.dataset.site][t.dataset.coordinate] = t.valueAsNumber;
        map().townSites = sites;
      });
      return;
    }
    if (t.matches('[data-overlay]')) {
      s.view.overlays[t.dataset.overlay] = t.checked;
      render();
      return;
    }
    if (!t.dataset.field) return;
    const rec = s.tab === 'maps' ? selected() : character();
    if (!rec) return;
    const key = t.dataset.field;
    const val = t.type === 'number' ? t.valueAsNumber : t.type === 'checkbox' ? t.checked : t.value;
    const lines = key === 'dialogue' ? val.split('\n').map(line => line.trim()).filter(Boolean) : null;
    if (lines && (rec.dialogue ?? []).join('\n') === lines.join('\n')) return;
    if (rec[key] === val || (typeof val === 'number' && !Number.isFinite(val))) return;
    if (activeEdit !== t) {
      remember();
      activeEdit = t;
    }
    if (lines) {
      if (lines.length) rec.dialogue = lines;
      else delete rec.dialogue;
    } else {
      rec[key] = val;
      if (key === 'appearanceAssetId' || key === 'assetId') {
        const a = asset(val);
        retainCompatibleAppearance(rec, a);
        if (key === 'appearanceAssetId') {
          for (const map of s.draft.maps) {
            for (const spawn of map.spawns) {
              if (spawn.characterId === rec.id) retainCompatibleAppearance(spawn, a);
            }
          }
        }
      }
    }
    updateStatus();
    if (s.tab === 'maps')
      root.querySelector('.bs-board').innerHTML = drawMap(map(), s.draft, s.selectedId, s.view);
    if (s.tab === 'maps' && rec === map().terrain) {
      root.querySelector('[data-survey]').textContent = metres(rec.baseHeight - rec.seaLevel);
      root.querySelector('.bs-feature-rows .selected small').textContent = metres(rec.seaLevel);
    } else if (s.tab === 'maps' && rec.kind) {
      root.querySelector('[data-survey]').textContent = featureMeasure(rec, map().terrain);
    }
    if (s.tab === 'maps' && (rec === map().terrain || rec.kind))
      root.querySelector('[data-shoreline-report]').innerHTML = shorelineReport(map());
    if ((s.tab === 'characters' || rec.kind || startsOf(map()).includes(rec)) && key === 'name') {
      root.querySelector('.bs-title h2').textContent = val;
      const picked = root.querySelector(
        s.tab === 'maps' ? '.bs-feature-rows .selected strong' : '.bs-row.selected strong',
      );
      if (picked) picked.textContent = val;
    }
    if (t.tagName === 'SELECT') render();
  }
  function onClick(e) {
    const el = e.target.closest('[data-action]');
    if (el && root.contains(el)) act(el.dataset.action, el.dataset.id, el);
  }
  function filterMapList() {
    const query = root.querySelector('[data-map-search]')?.value.trim().toLowerCase() || '';
    for (const row of root.querySelectorAll('.bs-side [data-action="select"]')) {
      row.hidden = !!query && !(row.textContent + ' ' + row.dataset.id).toLowerCase().includes(query);
    }
  }
  function onInput(e) {
    if (e.target.matches('[data-map-search]')) {
      s.mapFilter = e.target.value;
      filterMapList();
      return;
    }
    if (e.target.type === 'search') {
      s.search = e.target.value;
      const node = root.querySelector('.bs-record-rows');
      const temp = document.createElement('div');
      temp.innerHTML = recordsSidebar('character', s.draft.characters, s.characterId);
      node.replaceWith(temp.querySelector('.bs-record-rows'));
      return;
    }
    change(e);
  }
  function onBlur(e) {
    if (e.target.type === 'number' && e.target.dataset.field && e.target.value === '')
      e.target.value = selected()?.[e.target.dataset.field] ?? '';
    activeEdit = null;
  }
  function keys(e) {
    if (modal) {
      if (e.key === 'Escape') act('cancel');
      if (e.key === 'Tab') {
        const id = document.activeElement?.dataset.action;
        e.preventDefault();
        root.querySelector('[data-action="' + (id === 'cancel' ? 'launch' : 'cancel') + '"]').focus();
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      act('save');
      return;
    }
    if (e.target.matches?.('input,textarea,select')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      act(e.shiftKey ? 'redo' : 'undo');
    }
    if (e.key === 'Escape' && menu) {
      menu = '';
      render();
    }
  }
  const abort = new AbortController();
  for (const [event, fn] of [
    ['click', onClick],
    ['input', onInput],
    ['change', change],
    ['focusout', onBlur],
  ])
    root.addEventListener(event, fn, { signal: abort.signal });
  document.addEventListener('keydown', keys, { signal: abort.signal });
  window.addEventListener(
    'beforeunload',
    (e) => {
      if (dirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    },
    { signal: abort.signal },
  );
  s.launchSaved = () => goPlay();
  render();
  return () => {
    closed = true;
    ++epoch;
    abort.abort();
    previewCleanup?.();
    delete s.launchSaved;
  };
}
