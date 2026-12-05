import {
  appearanceFields, appearanceModel, resolveAppearance, validateAppearance,
} from '../content/appearance.js';
import { waterAppearance } from '../content/living.js';

const CUSTOMIZE_RANGE = 1.25;

// A request names a specific actor or placement. The authored asset and map stay
// reusable, even when several instances of that asset are in the same scene.
export function createCustomization(world, project, source) {
  const authoredPlacements = new Map(source.placements.map((p) => [p.id, p]));
  const characters = new Map((project.characters || []).map((c) => [c.id, c]));
  const assets = new Map();
  for (const asset of project.assets) {
    const model = appearanceModel(asset);
    if (appearanceFields(model).length)
      assets.set(asset.id, { asset, model, radius: Math.hypot(...(asset.footprint || [])) / 2 });
  }

  function subjectsInReach(actor) {
    const result = [];
    const self = actor === world.player;
    const character = self ? undefined : characters.get(actor.characterId);
    const avatar = assets.get(self ? source.player.assetId : character?.appearanceAssetId);
    const rowan = actor.visualId === 'rowan' || (actor.settled && actor.name === 'Rowan');
    if (avatar && ['villager', 'tabby'].includes(avatar.model) && !rowan) {
      result.push({
        ...avatar,
        targetId: 'town/self/' + actor.id,
        name: self ? 'Your wardrobe' : (actor.name || character.name) + '’s wardrobe',
        record: actor,
        inherited: character?.appearance,
        authored: self ? source.player.appearance : source.spawns.find((s) => s.id === actor.id)?.appearance,
      });
    }
    for (const stack of world.living.account(actor).pockets) {
      const item = world.living.state.items[stack.definitionId];
      const form = assets.get(waterAppearance(item));
      if (form?.model !== 'can') continue;
      result.push({
        ...form,
        targetId: 'pocket/' + stack.id,
        instanceId: stack.id,
        name: item.name,
        record: stack,
      });
    }
    if (actor.location !== 'outdoors') return result;
    for (const placement of world.placements) {
      const definition = assets.get(placement.assetId);
      if (!definition) continue;
      const { asset, model, radius } = definition;
      if (Math.hypot(actor.x - placement.x, actor.z - placement.z) > radius + CUSTOMIZE_RANGE) continue;
      if (model === 'cottage') {
        const town = world.town.state;
        const owner = town.homes[town.entrances[placement.id] || placement.id]?.owner;
        if (owner && owner !== actor.id) continue;
      }
      if (world.distanceTo(actor, placement.id) > CUSTOMIZE_RANGE) continue;
      result.push({
        ...definition,
        targetId: placement.id,
        name: placement.name || asset.name,
        record: placement,
        authored: authoredPlacements.get(placement.id)?.appearance,
      });
    }
    return result;
  }
  return {
    subjects(actor) {
      return subjectsInReach(actor).map(({ targetId, instanceId, name, asset, model, inherited, authored, record }) => ({
        targetId, ...(instanceId && { instanceId }), name, asset, model,
        selection: resolveAppearance(model, asset.appearance, inherited, record.appearance),
        authoredSelection: resolveAppearance(model, asset.appearance, inherited, authored),
      }));
    },
    actions(actor) {
      return subjectsInReach(actor).map(({ record, targetId, instanceId, name }) => ({
        type: 'set-appearance', targetId, ...(instanceId && { instanceId }),
        label: record === actor ? 'Open wardrobe' : (instanceId ? 'Dye ' : 'Customize ') + name,
      }));
    },
    request(actor, action) {
      if (action.type !== 'set-appearance') return null;
      const subject = subjectsInReach(actor).find((s) => s.targetId === action.targetId);
      if (!subject || (action.instanceId !== undefined && action.instanceId !== subject.instanceId))
        return { ok: false, reason: 'This appearance is unavailable here.' };
      const patch = action.appearance;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch) || !Object.keys(patch).length)
        return { ok: false, reason: 'Choose an appearance change.' };
      const { model, record, authored } = subject;
      const fields = appearanceFields(model);
      const next = { ...record.appearance };
      for (const [key, value] of Object.entries(patch)) {
        if (!fields.some((f) => f.key === key)) return { ok: false, reason: 'Unknown appearance option.' };
        if (value !== 'authored') next[key] = value;
        else if (authored && Object.hasOwn(authored, key)) next[key] = authored[key];
        else delete next[key];
      }
      const errors = validateAppearance(model, next);
      if (errors.length) return { ok: false, reason: errors[0] };
      if (Object.keys(next).length) record.appearance = next;
      else delete record.appearance;
      return { ok: true, reason: record === actor ? 'Wardrobe updated.' : subject.name + ' updated.' };
    },
  };
}
