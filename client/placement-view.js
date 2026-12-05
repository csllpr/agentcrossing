import * as T from 'three';
import { appearanceModel, resolveAppearance } from '../content/appearance.js';
import { disposeTree } from './geometry.js';
import { modelFactory } from './models.js';

// Each placement keeps its scene node when its finish changes. Identical static
// models share geometry until the last placement using that variation changes.
export async function placementViews(placements, assets) {
  const assetIds = [...new Set(placements.map((p) => p.assetId))];
  const factories = new Map(
    await Promise.all(assetIds.map(async (id) => {
      const asset = assets.find((record) => record.id === id);
      return [id, { asset, build: await modelFactory(asset) }];
    })),
  );
  const variations = new Map();
  return placements.map((state) => {
    const root = new T.Group();
    const { asset, build } = factories.get(state.assetId);
    let appearance, model, shared;
    function update() {
      if (model && appearance === state.appearance) return false;
      appearance = state.appearance;
      const selection = resolveAppearance(appearanceModel(asset), asset.appearance, appearance);
      if (model && !shared) {
        model.userData.setAppearance?.(selection);
        return false;
      }
      const key = JSON.stringify([state.assetId, selection]);
      if (shared?.key === key) return false;
      if (model) {
        root.remove(model);
        if (shared && --shared.users === 0) {
          variations.delete(shared.key);
          disposeTree(shared.template);
        }
      }
      shared = variations.get(key);
      if (!shared) {
        model = build(appearance);
        // Animated joints and wet soil belong to the individual instance.
        if (!Object.keys(model.userData).length) {
          shared = { key, template: model, users: 0 };
          variations.set(key, shared);
        }
      }
      if (shared) {
        shared.users++;
        model = shared.template.clone();
      }
      root.add(model);
      model.userData.setWet?.(state.wet);
      return true;
    }
    update();
    return { root, update, setWet: (wet) => model.userData.setWet?.(wet) };
  });
}
