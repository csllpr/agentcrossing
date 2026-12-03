import * as T from 'three';
import { createModel, animateActor } from './models.js';

export async function residentView(state, project, world) {
  const character = { ...project.characters.find((c) => c.id === state.characterId) };
  if (state.name) character.name = state.name;
  const asset = (id) => project.assets.find((a) => a.id === id);
  const model = await createModel(asset(character.appearanceAssetId));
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

export async function wateringView(state, model, project, world) {
  const asset = project.assets.find((a) => a.id === 'watering-can');
  const tool = asset ? await createModel(asset) : new T.Group();
  (model.userData.grip || model).add(tool);
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(0.037, 7, 6),
    new T.MeshBasicMaterial({ color: '#a7e4e9' }),
    9,
  );
  drops.frustumCulled = false;
  const tip = new T.Vector3(),
    matrix = new T.Matrix4();
  function update() {
    tool.visible =
      (world.living ? world.living.equipped(state)?.definitionId : state.toolAssetId) === 'watering-can';
    drops.visible = state.mode === 'watering';
    if (!drops.visible) return;
    tool.localToWorld(tip.set(0.6, 0.56, 0.02));
    for (let i = 0; i < drops.count; i++) {
      const t = (world.time * 1.9 + i / drops.count) % 1;
      matrix.makeTranslation(
        tip.x + Math.sin(model.rotation.y) * t * 0.3 + Math.sin(i * 22) * 0.035,
        Math.max(state.y + 0.2, tip.y - 0.92 * t * t),
        tip.z + Math.cos(model.rotation.y) * t * 0.3 + Math.cos(i * 11) * 0.036,
      );
      drops.setMatrixAt(i, matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  }
  return { drops, update };
}
