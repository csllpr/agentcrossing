import * as T from 'three';
import { wateringView } from './watering-view.js';
export { wateringView } from './watering-view.js';
import { rowanModel } from './rowan.js';
import { createModel, animateActor } from './models.js';

export async function residentView(state, project, world) {
  const character = { ...project.characters.find((c) => c.id === state.characterId) };
  if (state.name) character.name = state.name;
  const asset = (id) => project.assets.find((a) => a.id === id);
  const model =
    state.visualId === 'rowan' || (state.settled && state.name === 'Rowan')
      ? rowanModel()
      : await createModel(asset(character.appearanceAssetId));
  const water = await wateringView(state, model, project, world);
  const bed = world.placements.find((p) => p.id === state.targetId);
  function update() {
    model.position.set(state.x, state.y, state.z);
    model.rotation.y = T.MathUtils.degToRad(state.rotation);
    animateActor(model, state.mode, world.time, state.progress);
    water.update();
  }
  return { state, character, model, drops: water.drops, bed, update };
}
