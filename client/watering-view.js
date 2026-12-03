import * as T from 'three';
import { waterAppearance } from '../content/living.js';
import { createModel } from './models.js';

export async function wateringView(state, model, project, world) {
  const forms = new Set(Object.values(world.living.state.items).map(waterAppearance).filter(Boolean));
  const tools = new Map(
    await Promise.all(
      [...forms].map(async (id) => {
        const asset = project.assets.find((a) => a.id === id);
        const tool = asset ? await createModel(asset) : new T.Group();
        tool.name = 'held-water-tool:' + id;
        tool.visible = false;
        (model.userData.grip || model).add(tool);
        return [id, tool];
      }),
    ),
  );
  model.userData.waterTools = tools;
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(0.037, 7, 6),
    new T.MeshBasicMaterial({ color: '#a7e4e9' }),
    9,
  );
  drops.frustumCulled = false;
  const tip = new T.Vector3(),
    matrix = new T.Matrix4();
  function update() {
    const equipped = world.living.equipped(state);
    const form = waterAppearance(world.living.state.items[equipped?.definitionId]);
    const tool = tools.get(form);
    for (const mesh of tools.values()) mesh.visible = mesh === tool;
    drops.visible = state.mode === 'watering' && Boolean(tool);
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
