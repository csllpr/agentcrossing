import * as T from 'three';
import { onPlazaPath } from '../content/plaza-paths.js';
import { surfaceAt } from '../content/terrain.js';
import { Clay, group, random, surface } from './geometry.js';
import { foldedLeaf } from './terrain-edge-dressing.js';

function nearFootprints(objects) {
  const boxes = objects.map((p) => {
    const angle = T.MathUtils.degToRad(p.rotation || 0);
    return { x: p.x, z: p.z, hx: p.width / 2, hz: p.depth / 2, cos: Math.cos(angle), sin: Math.sin(angle) };
  });
  return (x, z, margin) => boxes.some((box) => {
    const dx = x - box.x, dz = z - box.z;
    return Math.abs(dx * box.cos - dz * box.sin) <= box.hx + margin &&
      Math.abs(dx * box.sin + dz * box.cos) <= box.hz + margin;
  });
}

export function meadowPatches(map, assets, paths, edges = []) {
  const patches = [], rng = random(712);
  const footprints = new Map(assets.map((a) => [a.id, a.footprint]));
  const props = map.placements.flatMap((p) => {
    const size = footprints.get(p.assetId);
    return size ? [{ ...p, width: size[0], depth: size[1] }] : [];
  });
  const surfaces = map.terrain?.features.filter((f) => ['road', 'bridge', 'slope'].includes(f.kind)) ?? [];
  const occupied = nearFootprints([...props, ...surfaces]);
  const count = Math.min(1850, Math.ceil(map.width * map.depth * 0.24));
  for (let i = 0; i < count; i++) {
    const cx = (rng() - 0.5) * map.width, cz = (rng() - 0.5) * map.depth;
    const pick = rng();
    const kind = pick < 0.58 ? 'grass' : pick < 0.78 ? 'clover' : pick < 0.91 ? 'daisy' : 'pebbles';
    const tufts = 1 + Math.floor(rng() * 4);
    for (let j = 0; j < tufts; j++) {
      const x = cx + (rng() - 0.5) * 1.35, z = cz + (rng() - 0.5) * 1.35;
      const scale = 0.68 + rng() * 0.55, yaw = rng() * Math.PI * 2;
      const margin = 0.24 * scale;
      if (Math.abs(x) + margin > map.width / 2 || Math.abs(z) + margin > map.depth / 2) continue;
      const { kind: ground, height } = surfaceAt(map, x, z);
      if (ground !== 'land' && ground !== 'height') continue;
      if (onPlazaPath(paths, x, z, margin) || occupied(x, z, margin)) continue;
      // The shaped lip has its own planting and may recede inside the map rectangle.
      if (edges.some(({ a, b }) =>
        x > Math.min(a.x, b.x) - 0.55 && x < Math.max(a.x, b.x) + 0.55 &&
        z > Math.min(a.z, b.z) - 0.55 && z < Math.max(a.z, b.z) + 0.55
      )) continue;
      patches.push({ kind, x, z, height, scale, yaw });
    }
  }
  return patches;
}

function tuft(kind) {
  const b = new Clay(), rng = random(835);
  const stone = new T.IcosahedronGeometry(1, 0);
  if (kind === 'pebbles') {
    for (const [x, z, s, color] of [[0, 0, 0.09, '#afb1a1'], [0.10, 0.05, 0.041, '#c1b498'], [-0.07, 0.08, 0.035, '#989e8d']]) {
      b.piece(stone, color, [x, s * 0.2, z], [s, s * 0.47, s * 0.76], [0.18, rng() * 3, 0.12]);
    }
  } else if (kind === 'clover') {
    for (const [x, z, s] of [[0, 0, 1], [0.10, -0.04, 0.72], [-0.06, 0.09, 0.62]]) {
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3 + s;
        b.piece(stone, i % 2 ? '#71a46b' : '#83af70',
          [x + 0.032 * s * Math.sin(a), 0.035 * s, z + 0.032 * s * Math.cos(a)],
          [0.034 * s, 0.012 * s, 0.052 * s], [-0.35, a, 0]);
      }
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, h = 0.09 + rng() * 0.12;
      b.piece(foldedLeaf, ['#82ad69', '#71995e', '#a2bd73'][i % 3],
        [Math.sin(a) * 0.035, 0, Math.cos(a) * 0.035],
        [0.019 + rng() * 0.025, h, h * 1.45], [0, a, 0]);
    }
    if (kind === 'daisy') {
      const head = [0.045, 0.19, 0.027];
      b.stick([0, 0, 0], head, 0.008, '#71965d', 0.006, 4);
      for (let j = 0; j < 6; j++) {
        const a = j * Math.PI / 3;
        b.piece(stone, '#f9ecc9', [head[0] + 0.028 * Math.sin(a), head[1], head[2] + 0.028 * Math.cos(a)],
          [0.017, 0.011, 0.031], [0, a, 0]);
      }
      b.piece(stone, '#e3b85a', [head[0], head[1] + 0.008, head[2]], [0.018, 0.012, 0.018]);
    }
  }
  stone.dispose();
  return b.finish(new T.Group()).geometry;
}

export function addMeadowClutter(scene, map, assets, paths, edges) {
  const patches = meadowPatches(map, assets, paths, edges);
  const meadow = group(scene);
  meadow.name = 'Meadow undergrowth';
  const transform = new T.Object3D();
  const batches = [];
  for (const [kind, plants] of Object.entries(Object.groupBy(patches, (p) => p.kind))) {
    const batch = new T.InstancedMesh(tuft(kind), surface, plants.length);
    for (const [i, p] of plants.entries()) {
      transform.position.set(p.x, p.height, p.z);
      transform.scale.setScalar(p.scale);
      transform.rotation.y = p.yaw;
      transform.updateMatrix();
      batch.setMatrixAt(i, transform.matrix);
    }
    batch.receiveShadow = true;
    meadow.add(batch);
    batches.push({ batch, plants, original: batch.instanceMatrix.array.slice() });
  }
  // Town fixtures can cover a tuft after planting. Compact the original
  // matrices on an outdoor edit so removing a path restores the same patch.
  return (fixtures) => {
    const covered = nearFootprints(fixtures);
    for (const { batch, plants, original } of batches) {
      let count = 0;
      for (const [i, p] of plants.entries()) {
        if (covered(p.x, p.z, 0.24 * p.scale)) continue;
        batch.instanceMatrix.array.set(original.subarray(i * 16, i * 16 + 16), count++ * 16);
      }
      batch.count = count;
      batch.instanceMatrix.needsUpdate = true;
    }
  };
}
