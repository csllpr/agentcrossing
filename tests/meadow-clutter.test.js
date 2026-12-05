import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { readFileSync } from 'node:fs';
import { meadowPatches, addMeadowClutter } from '../client/meadow-clutter.js';
import { buildTerrainContours } from '../client/terrain-contours.js';
import { plazaPaths, onPlazaPath } from '../content/plaza-paths.js';
import { surfaceAt } from '../content/terrain.js';
import { disposeTree } from '../client/geometry.js';

const { maps, assets } = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));
for (const map of maps) {
  test(map.name + ' roots meadow patches on open turf', () => {
    const paths = plazaPaths(map, assets);
    const { edges } = buildTerrainContours(map);
    const patches = meadowPatches(map, assets, paths, edges);
    assert.equal(new Set(patches.map((p) => p.kind)).size, 4);
    for (const p of patches) {
      const ground = surfaceAt(map, p.x, p.z);
      assert.ok(['land', 'height'].includes(ground.kind));
      assert.equal(p.height, ground.height);
      assert.equal(onPlazaPath(paths, p.x, p.z, 0.24 * p.scale), false);
    }
  });
}

test('laying and removing a rotated fixture restores the original instances on a legacy meadow', () => {
  const map = { width: 20, depth: 16, placements: [] };
  const scene = new Scene();
  const clearMeadow = addMeadowClutter(scene, map, [], plazaPaths(map, []));
  const batches = scene.getObjectByName('Meadow undergrowth').children;
  const original = batches.map((b) => b.instanceMatrix.array.slice());
  const count = () => batches.reduce((n, b) => n + b.count, 0);
  const before = count();
  clearMeadow([{ x: 0, z: 0, width: 13, depth: 1, rotation: 90 }]);
  assert.ok(count() < before);
  for (const b of batches) {
    for (let i = 0; i < b.count; i++) {
      const a = b.instanceMatrix.array;
      assert.ok(Math.abs(a[i * 16 + 12]) > 0.5 || Math.abs(a[i * 16 + 14]) > 6.5);
    }
  }
  clearMeadow([]);
  assert.equal(count(), before);
  batches.forEach((b, i) => assert.deepEqual(b.instanceMatrix.array, original[i]));
  disposeTree(scene);
});
