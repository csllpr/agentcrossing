import { validLines } from './dialogue.js';
import { appearanceFields, appearanceModel, validateAppearance, validateAppearanceRecipe } from './appearance.js';
import { lifeStations, validateLifeKit } from './living.js';
import { townSites, validateTownSites } from './town-kit.js';
import { validateTemplates } from './templates.js';
import { BODY_RADIUS, validateTerrain } from './terrain.js';

// All project references are stable IDs. Array order is purely presentational.
export const controllerIds = ['gardening', 'wait-after-talk'];
const lists = ['maps', 'characters', 'assets'];
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;
const positive = (value) => Number.isFinite(value) && value > 0;
const list = (value) => (Array.isArray(value) ? value : []);

export function defaultMap(project) {
  return project.maps.find((map) => map.id === project.defaultMapId) || project.maps[0];
}

export function validateProject(project) {
  const issues = [];
  const report = (owner, message) => issues.push({ owner, message });
  if (project?.version !== 1) report('project', 'Expected project format version 1.');
  const globalIds = new Set();
  function records(owner, value, ids) {
    if (!Array.isArray(value)) report(owner, 'Expected a list of records.');
    return list(value).filter((record, index) => {
      if (!record || typeof record !== 'object' || !nonEmpty(record.id) || !identifier.test(record.id)) {
        report(owner + '[' + index + ']', 'Expected a record with a stable ID.');
        return false;
      }
      if (ids.has(record.id)) report(record.id, 'Duplicate stable ID.');
      ids.add(record.id);
      return true;
    });
  }
  const [maps, characters, assets] = lists.map((key) => records(key, project?.[key], globalIds));
  if (project?.defaultMapId !== undefined && !maps.some((m) => m.id === project.defaultMapId))
    report('project', 'Unknown default map ' + project.defaultMapId + '.');
  if (!maps.length) report('maps', 'At least one map is required.');
  const assetById = new Map(assets.map((asset) => [asset.id, asset]));
  function appearance(owner, asset, value) {
    for (const issue of validateAppearance(appearanceModel(asset), value)) report(owner, issue);
  }
  const characterById = new Map(characters.map((c) => [c.id, c]));
  function reference(owner, field, id, known) {
    if (!known.has(id)) report(owner, field + ' references missing ID ' + String(id) + '.');
  }
  for (const record of [...maps, ...characters, ...assets]) {
    if (!nonEmpty(record.name)) report(record.id, 'Display name is required.');
  }
  for (const asset of assets) {
    if (asset.appearanceModel !== undefined && !appearanceFields(asset.appearanceModel).length)
      report(asset.id, 'Unknown modular appearance model.');
    if (asset.recipe !== undefined) {
      const issue = validateAppearanceRecipe(asset, asset.recipe);
      if (issue) report(asset.id, issue);
    }
    appearance(asset.id, asset, asset.appearance);
    if (asset.type !== 'model') report(asset.id, 'Expected asset type model.');
    if (!/^content\/models\/[\w.-]+\.json$/.test(asset.source))
      report(asset.id, 'Expected a project model JSON source path.');
    if (typeof asset.provenance !== 'string') report(asset.id, 'Provenance must be text.');
    if (asset.footprint?.length !== 2 || !Array.isArray(asset.footprint) || !asset.footprint.every(positive))
      report(asset.id, 'Footprint needs positive width and depth in metres.');
  }
  for (const c of characters) {
    reference(c.id, 'appearanceAssetId', c.appearanceAssetId, assetById);
    appearance(c.id, assetById.get(c.appearanceAssetId), c.appearance);
    if (c.dialogue !== undefined && !validLines(c.dialogue)) report(c.id, 'Dialogue needs a list of nonempty lines.');
    if (typeof c.description !== 'string') report(c.id, 'Description must be text.');
    if (!controllerIds.includes(c.controllerId)) report(c.id, 'Unknown controller ' + c.controllerId + '.');
  }
  for (const m of maps) {
    if (!positive(m.width) || !positive(m.depth)) report(m.id, 'Expected positive map width and depth.');
    const localIds = new Set();
    const placements = records(m.id + '.placements', m.placements, localIds);
    const spawns = records(m.id + '.spawns', m.spawns, localIds);
    const starts = m.testStarts === undefined ? [] : records(m.id + '.testStarts', m.testStarts, localIds);
    validateTerrain(m, report, localIds);
    validateTownSites(m, report, assets);
    for (const start of starts) {
      const owner = m.id + '/' + start.id;
      transform(owner, start);
      if (!nonEmpty(start.name)) report(owner, 'Test start needs a name.');
      if (Math.abs(start.x) > m.width / 2 - BODY_RADIUS || Math.abs(start.z) > m.depth / 2 - BODY_RADIUS)
        report(owner, 'Leave space for the player inside the map boundary.');
      for (const placement of placements) {
        const footprint = assets.find((a) => a.id === placement.assetId)?.footprint;
        if (!Array.isArray(footprint)) continue;
        const a = (placement.rotation * Math.PI) / 180,
          dx = start.x - placement.x,
          dz = start.z - placement.z;
        if (
          Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) <= footprint[0] / 2 + BODY_RADIUS &&
          Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) <= footprint[1] / 2 + BODY_RADIUS
        )
          report(owner, 'Start is obstructed by ' + placement.id + '.');
      }
    }
    function transform(owner, r) {
      if (![r?.x, r?.z, r?.rotation].every(Number.isFinite))
        report(owner, 'Transform needs finite x, z and rotation.');
      else if (Math.abs(r.x) > m.width / 2 || Math.abs(r.z) > m.depth / 2)
        report(owner, 'Position is outside ' + m.name + '.');
    }
    transform(m.id + '.player', m.player);
    reference(m.id, 'player.assetId', m.player?.assetId, assetById);
    appearance(m.id + '/player', assetById.get(m.player?.assetId), m.player?.appearance);
    for (const p of placements) {
      transform(m.id + '/' + p.id, p);
      reference(p.id, 'assetId', p.assetId, assetById);
      appearance(m.id + '/' + p.id, assetById.get(p.assetId), p.appearance);
      if (p.assetId === 'flower-bed' || 'wet' in p) {
        if (typeof p.wet !== 'boolean') report(p.id, 'Initial wetness must be true or false.');
      }
    }
    for (const s of spawns) {
      transform(m.id + '/' + s.id, s);
      reference(s.id, 'characterId', s.characterId, characterById);
      const character = characterById.get(s.characterId);
      appearance(m.id + '/' + s.id, assetById.get(character?.appearanceAssetId), s.appearance);
      if (s.toolAssetId != null) reference(s.id, 'toolAssetId', s.toolAssetId, assetById);
      const assignment = s.assignment ?? (s.targetId ? { type: 'water', targetId: s.targetId } : null);
      if (assignment) {
        const target = placements.find((p) => p.id === assignment.targetId);
        const fixture = String(assignment.targetId).split(':');
        const knownSite =
          (fixture[0] === 'life' && Object.hasOwn(lifeStations, fixture[1])) ||
          (/^town\/(?:council|ferry|bank\/[+-]?1|cliff\/[+-]?1)$/.test(assignment.targetId) &&
            Object.keys(townSites(m)).length > 0);
        if (
          !nonEmpty(assignment.type) ||
          (!target && !knownSite) ||
          (assignment.type === 'water' &&
            target?.assetId !== 'flower-bed' &&
            assignment.targetId !== 'life:patch')
        )
          report(s.id, 'Invalid activity or target (' + assignment.targetId + ').');
      }
    }
  }
  if (project) {
    validateTemplates({...project,maps}, report);
    const templateArrivals = list(project.templates).filter(t => t?.starterKit !== undefined)
      .map(t => ({id: t.id, player:{starterKit:t.starterKit}}));
    validateLifeKit(
      { ...project, maps: [...maps.map((m) => ({ ...m, placements:list(m.placements).filter(Boolean), spawns: list(m.spawns).filter(Boolean) })), ...templateArrivals], assets },
      report,
    );
  }
  return issues;
}

// Placement IDs have map scope. Supplying a map ID requests incoming activity
// links for that placement, even when a catalog record has the same ID.
export function usages(project, id, mapId) {
  const results = [];
  if (mapId !== undefined) {
    const map = project.maps.find((record) => record.id === mapId);
    for (const [kind, site] of Object.entries(map?.lifeStations ?? {}))
      if (site.placementId === id)
        results.push({ kind: 'facility', mapId, placementId: id, label: lifeStations[kind] });
    for (const spawn of map?.spawns || []) {
      if ((spawn.assignment?.targetId ?? spawn.targetId) === id)
        results.push({ kind: 'target', mapId, placementId: spawn.id, label: map.name + ' / ' + spawn.id });
    }
    return results;
  }
  for (const c of project.characters) {
    if (c.appearanceAssetId === id) results.push({ kind: 'character', characterId: c.id, label: c.name });
  }
  for (const m of project.maps) {
    const add = (kind, p) =>
      results.push({ kind, mapId: m.id, placementId: p.id, label: m.name + ' / ' + p.id });
    for (const [kind, site] of Object.entries(m.lifeStations ?? {})) {
      if (
        mapId === undefined &&
        site.placementId &&
        m.placements.find((p) => p.id === site.placementId)?.assetId === id
      )
        results.push({
          kind: 'facility',
          mapId: m.id,
          placementId: site.placementId,
          label: m.name + ' / ' + lifeStations[kind],
        });
    }
    if (m.player.assetId === id) results.push({ kind: 'player', mapId: m.id, label: m.name + ' / player' });
    for (const p of m.placements) if (p.assetId === id) add('placement', p);
    for (const s of m.spawns) {
      if (s.characterId === id) add('spawn', s);
      if (s.toolAssetId === id || s.equipment?.some((e) => (e.definitionId ?? e) === id)) add('tool', s);
    }
  }
  return results;
}

export const serializeProject = (project) => JSON.stringify(project, null, 2) + '\n';
export function parseProject(text) {
  return JSON.parse(text);
}
