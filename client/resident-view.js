import * as T from 'three';
import { createModel, animateActor } from './models.js';

export async function residentView(state, project, world) {
  const character = project.characters.find((c) => c.id === state.characterId);
  const asset = (id) => project.assets.find((a) => a.id === id);
  const [model, tool] = await Promise.all([
    createModel(asset(character.appearanceAssetId)),
    createModel(asset(state.toolAssetId)),
  ]);
  (model.userData.grip || model).add(tool);
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(0.037, 7, 6),
    new T.MeshBasicMaterial({ color: '#a7e4e9' }),
    9,
  );
  drops.frustumCulled = false;
  const tip = new T.Vector3(),
    matrix = new T.Matrix4();
  const bed = world.placements.find((p) => p.id === state.targetId);
  function update() {
    model.position.set(state.x, state.y, state.z);
    model.rotation.y = T.MathUtils.degToRad(state.rotation);
    animateActor(model, state.mode, world.time, state.progress);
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
  return { state, character, model, drops, bed, update };
}
