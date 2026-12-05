import { appearanceModel, validateAppearance } from '../content/appearance.js';
import { validLines } from '../content/dialogue.js';
import { validateTerrain } from '../content/terrain.js';
import { DAY_MINUTES } from './day-clock.js';

const modes = new Set(['idle', 'waiting', 'watering', 'walking', 'talking']);
const minute = (value) => Number.isFinite(value) && value >= 0 && value < DAY_MINUTES;
const positiveCount = (value) => Number.isSafeInteger(value) && value >= 0;
const pose = (record) => record && [record.x, record.z, record.rotation].every(Number.isFinite);
function damaged(field) {
  throw new Error('Damaged gameplay snapshot (' + field + ')');
}

export function validateSnapshot(data, world, project) {
  if (![1, 2].includes(data?.version)) throw new Error('Unsupported gameplay snapshot version');
  if (data.version === 2 && (
    !positiveCount(data.day) || data.day < 1 || !minute(data.calendarMinute) ||
    !positiveCount(data.sequence) || data.living?.day !== data.day
  )) damaged('played calendar');
  if (
    data.mapId !== world.map.id ||
    !Number.isFinite(data.time) ||
    data.time < 0 ||
    !minute(data.clock?.minutes) ||
    !Number.isFinite(data.clock.scale) ||
    data.clock.scale < 0 ||
    (data.day != null && (!positiveCount(data.day) || data.day < 1)) ||
    (data.calendarMinute != null && !minute(data.calendarMinute)) ||
    (data.sequence != null && !positiveCount(data.sequence))
  )
    damaged('clock');

  if (!Array.isArray(data.residents) || data.player?.id !== 'player') damaged('actors');
  const actorIds = new Set(['player']);
  for (const resident of data.residents) {
    if (typeof resident?.id !== 'string' || actorIds.has(resident.id)) damaged('resident ID');
    actorIds.add(resident.id);
    const spawn = world.residents.find((r) => r.id === resident.id);
    if (spawn ? resident.settled || resident.characterId !== spawn.characterId : !resident.settled)
      damaged('resident identity');
  }
  if (!world.residents.every((r) => actorIds.has(r.id))) damaged('missing resident');
  if (!Array.isArray(data.placements) || data.placements.length !== world.placements.length)
    damaged('placements');
  function checkAppearance(record, assetId) {
    if (record.appearance === undefined) return;
    const asset = project.assets.find((a) => a.id === assetId);
    if (validateAppearance(appearanceModel(asset), record.appearance).length) damaged('appearance');
  }
  const placementIds = new Set();
  for (const p of data.placements) {
    if (
      !pose(p) ||
      placementIds.has(p.id) ||
      !world.placements.some((q) => p.id === q.id && p.assetId === q.assetId)
    )
      damaged('placement');
    if (p.assetId === 'flower-bed' && typeof p.wet !== 'boolean') damaged('soil');
    checkAppearance(p, p.assetId);
    placementIds.add(p.id);
  }
  if (data.terrain != null)
    validateTerrain(
      {
        id: world.map.id,
        width: world.map.width,
        depth: world.map.depth,
        terrain: data.terrain,
      },
      () => damaged('terrain'),
      placementIds,
    );
  const claims = new Set();
  for (const actor of [data.player, ...data.residents]) {
    if (actor === data.player && actor.assetId !== undefined && actor.assetId !== world.player.assetId)
      damaged('player asset');
    const actorAssetId = actor === data.player
      ? world.player.assetId
      : project.characters?.find((c) => c.id === actor.characterId)?.appearanceAssetId;
    checkAppearance(actor, actorAssetId);
    if (
      !pose(actor) ||
      ![actor.y, actor.progress].every(Number.isFinite) ||
      actor.progress < 0 ||
      actor.progress > 1 ||
      typeof actor.location !== 'string' ||
      !modes.has(actor.mode)
    )
      damaged('actor pose or activity');
    const knownLocation = actor.location === 'outdoors' || world.town.targets(actor).length > 0;
    if (!knownLocation) damaged('actor location');
    if (actor.mode === 'walking' && typeof actor.actionTarget !== 'string') damaged('walking target');
    if (actor.mode === 'watering') {
      const bed = data.placements.find((p) => p.id === actor.actionTarget);
      if (bed?.assetId !== 'flower-bed' || bed.wet || !actor.activeTool || claims.has(bed.id))
        damaged('watering claim');
      claims.add(bed.id);
    }
    if ((actor.mode === 'talking') !== (actor.id === data.conversationId)) damaged('conversation');
  }
  if (data.exchange != null) {
    const { initiatorId, index, lines } = data.exchange;
    if (
      !data.conversationId ||
      ![data.conversationId, 'player'].includes(initiatorId) ||
      !validLines(lines) ||
      !positiveCount(index) ||
      index >= lines.length
    )
      damaged('dialogue line');
  }
  if (data.conversationId != null && !data.residents.some((r) => r.id === data.conversationId))
    damaged('speaker');
}
