import { DAY_MINUTES } from './day-clock.js';

export function validateSnapshot(data, world) {
  if (![1,2].includes(data?.version)) throw new Error('Unsupported gameplay snapshot version');
  const bad = () => { throw new Error('Damaged gameplay snapshot'); };
  if (data.mapId !== world.map.id || !Number.isFinite(data.time) || data.time < 0 ||
    !Number.isFinite(data.clock?.minutes) || data.clock.minutes < 0 || data.clock.minutes >= DAY_MINUTES ||
    !Number.isFinite(data.clock.scale) || data.clock.scale < 0 ||
    (data.day != null && (!Number.isSafeInteger(data.day) || data.day < 1)) ||
    (data.calendarMinute != null && (!Number.isFinite(data.calendarMinute) || data.calendarMinute < 0 || data.calendarMinute >= DAY_MINUTES)) ||
    (data.sequence != null && (!Number.isSafeInteger(data.sequence) || data.sequence < 0))) bad();
  if (!Array.isArray(data.residents) || data.residents.filter((r) => !r?.settled).length !== world.residents.length ||
    !world.residents.every((r) => data.residents.some((s) => s?.id === r.id)) || data.player?.id !== 'player') bad();
  if (!Array.isArray(data.placements) || new Set(data.placements.map((p) => p?.id)).size !== data.placements.length ||
    !data.placements.every((p) => p && typeof p.assetId === 'string' && [p.x,p.z,p.rotation].every(Number.isFinite) &&
      (p.assetId !== 'flower-bed' || typeof p.wet === 'boolean'))) bad();
  const claims = new Set();
  for (const actor of [data.player,...data.residents]) {
    if (![actor.x,actor.z,actor.y,actor.rotation,actor.progress].every(Number.isFinite) ||
      actor.progress < 0 || actor.progress > 1 || typeof actor.location !== 'string' || typeof actor.mode !== 'string') bad();
    if (actor.mode === 'walking' && typeof actor.actionTarget !== 'string') bad();
    if (actor.mode === 'watering') {
      const bed = data.placements.find((p) => p.id === actor.actionTarget);
      if (bed?.assetId !== 'flower-bed' || bed.wet || !actor.activeTool || claims.has(bed.id)) bad();
      claims.add(bed.id);
    }
    if ((actor.mode === 'talking') !== (actor.id === data.conversationId)) bad();
  }
  if (data.conversationId != null && !data.residents.some((r) => r.id === data.conversationId)) bad();
}

