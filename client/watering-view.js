import * as T from 'three';
import { appearanceModel } from '../content/appearance.js';
import { waterAppearance } from '../content/living.js';
import { modelFactory } from './models.js';

export async function wateringView(state, model, project, world) {
  const forms = new Set(Object.values(world.living.state.items).map(waterAppearance).filter(Boolean));
  const tools = new Map(), builders = new Map(), defaults = new Map();
  await Promise.all([...forms].map(async (id) => {
    const asset = project.assets.find((a) => a.id === id);
    const build = asset ? await modelFactory(asset) : () => new T.Group();
    builders.set(id, build);
    if (appearanceModel(asset) === 'can') defaults.set(id, asset.appearance?.dyeColor);
    const tool = build();
    tool.name = 'held-water-tool:' + id;
    tool.visible = false;
    (model.userData.grip || model).add(tool);
    tools.set(id, tool);
  }));
  model.userData.waterTools = tools;
  const drops = new T.InstancedMesh(
    new T.SphereGeometry(0.037, 7, 6),
    new T.MeshBasicMaterial({ color: '#a7e4e9' }),
    9,
  );
  drops.frustumCulled = false;
  const tip = new T.Vector3(),
    matrix = new T.Matrix4();
  let lastStack, lastAppearance;
  function update() {
    const equipped = world.living.equipped(state);
    const form = waterAppearance(world.living.state.items[equipped?.definitionId]);
    const tool = tools.get(form);
    if (equipped !== lastStack || equipped?.appearance !== lastAppearance) {
      lastStack = equipped;
      lastAppearance = equipped?.appearance;
      if (defaults.has(form)) tool.userData.setAppearance({ dyeColor: lastAppearance?.dyeColor ?? defaults.get(form) });
    }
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
  return { drops, update, looseTool: (form, appearance) => builders.get(form)?.(appearance) };
}
