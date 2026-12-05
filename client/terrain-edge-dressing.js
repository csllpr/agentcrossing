import * as T from 'three';
import { onPlazaPath } from '../content/plaza-paths.js';
import { surfaceAt } from '../content/terrain.js';
import { random } from './geometry.js';
import { bankFootDistance, coastWeight } from './terrain-faces.js';

function solid(vertices, faces) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setIndex(faces.flat());
  geometry.computeVertexNormals();
  return geometry;
}

// A folded leaf with a bowed tip. Its triangular cross section catches light
// from either camera without a transparent card.
export const foldedLeaf = solid(
  [[-0.32, 0, 0], [0.32, 0, 0], [0, 0, -0.02],
   [-0.67, 0.46, 0.09], [0.67, 0.46, 0.09], [0, 0.47, 0.045], [0, 1, 0.44]],
  [[0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4], [2, 0, 3], [2, 3, 5],
   [3, 4, 6], [4, 5, 6], [5, 3, 6]],
);

function scallop() {
  const vertices = [[0, 0, -0.48]];
  const faces = [];
  // Flutes broaden from the hinge and scallop the edge of the open fan.
  for (const r of [0.36, 0.72, 1]) {
    for (let i = 0; i <= 18; i++) {
      const angle = (i / 18 - 0.5) * 2.36;
      const radius = r * (1 - (i % 2) * 0.09 * r);
      vertices.push([
        Math.sin(angle) * radius,
        Math.sin(Math.PI * r) * 0.63 + (1 - (i % 2)) * 0.22 * r,
        Math.cos(angle) * radius - 0.48,
      ]);
    }
  }
  for (let i = 1; i <= 18; i++) {
    faces.push([0, i, i + 1]);
    for (const j of [i, i + 19]) faces.push([j, j + 19, j + 20], [j, j + 20, j + 1]);
  }
  return solid(vertices, faces);
}

const shell = scallop();
const pebble = new T.IcosahedronGeometry(1, 0);
const stoneColors = ['#b6ada2', '#c1aa92', '#969f92', '#dbccad'];
const reedColors = ['#7d9d66', '#95ae70', '#698d6b', '#acb875'];
const tau = Math.PI * 2;
const choose = (list, rng) => list[Math.floor(rng() * list.length)];
const mix = (a, b, t) => a + (b - a) * t;

function reeds(clay, x, y, z, rng) {
  const height = 0.43 + rng() * 0.34;
  const phase = rng() * tau;
  for (let i = 0; i < 7; i++) {
    const angle = phase + i * 2.4;
    const h = height * (0.5 + 0.45 * rng());
    clay.piece(foldedLeaf, choose(reedColors, rng), [x + Math.sin(angle) * 0.065, y, z + Math.cos(angle) * 0.065],
      [0.048 + rng() * 0.032, h, h], [0, angle, 0]);
  }
  for (let i = 0; i < 2; i++) {
    const dx = (i ? 0.06 : -0.07) + rng() * 0.035;
    const top = [x + dx * 1.8, y + height * (i ? 0.78 : 1), z + dx];
    clay.stick([x + dx, y, z], top, 0.014, '#83965d', 0.014, 5);
    clay.ball(top, [0.033, 0.084, 0.033], i ? '#a16f50' : '#845e47', [0, 0, -dx], 7);
  }
}

function dressRiver(clay, map, p, tx, tz, rng) {
  const foot = bankFootDistance(p, map);
  if (foot < 0.10) return; // A sliver of water between two banks.
  const count = 2 + Math.floor(rng() * 4);
  const growsReeds = rng() < 0.60;
  for (let i = 0; i < count; i++) {
    const along = i === 0 ? 0 : (rng() - 0.5) * 0.92;
    const across = Math.min(p.bankWidth, foot + rng() * 0.10);
    const x = p.x + tx * along + p.nx * across;
    const z = p.z + tz * along + p.nz * across;
    if (surfaceAt(map, x, z).kind !== 'river') continue;
    const y = map.terrain.seaLevel;
    if (i === 0 && growsReeds) {
      reeds(clay, x, y - 0.08, z, rng);
    } else {
      const s = 0.11 + rng() * (i === 0 ? 0.25 : 0.14);
      clay.ball([x, y - s * 0.12, z], [s, s * 0.64, s * 0.75], choose(stoneColors, rng),
        [0.07, rng() * tau, rng() * 0.21], 7);
    }
  }
}

function dressDry(clay, map, p, tx, tz, rng) {
  // Cliff-top succulents sit in mats. Shingle collects in wider drifts.
  const cliff = p.kind === 'cliff';
  const count = cliff ? 3 : 4 + Math.floor(rng() * 3);
  const inset = 0.24 + 0.26 * rng();
  for (let i = 0; i < count; i++) {
    const along = (rng() - 0.5) * (cliff ? 0.42 : 1.0);
    const across = inset + rng() * 0.28;
    const x = p.x + tx * along - p.nx * across;
    const z = p.z + tz * along - p.nz * across;
    const { kind, height } = surfaceAt(map, x, z);
    if ((kind !== 'land' && kind !== 'height') || Math.abs(height - p.y) > 0.01) continue;
    const angle = rng() * tau;
    if (cliff) {
      const h = 0.08 + rng() * 0.10;
      for (let j = 0; j < 5; j++) {
        clay.piece(foldedLeaf, j % 2 ? '#91ab71' : '#799c74', [x, height, z], [h * 0.34, h, h * 1.75],
          [0, angle + j * 2.4, 0]);
      }
    } else if (i === 0) {
      const s = 0.12 + rng() * 0.06;
      clay.piece(shell, rng() < 0.35 ? '#e4bda8' : '#eee1c6', [x, height + 0.006, z],
        [s, s * 0.43, s * 1.15], [0, angle, 0]);
    } else {
      const s = 0.045 + rng() * 0.077;
      const color = i === 1 && rng() < 0.35 ? '#97b9aa' : choose(stoneColors, rng);
      clay.piece(pebble, color, [x, height + s * 0.12, z], [s, s * 0.40, s * 0.71],
        [0.08, angle, rng() * 0.14]);
    }
  }
}

// Sample by metres of exposed edge. Joints in the terrain mesh and joins
// between authored river rectangles do not attract extra reeds or pebbles.
export function dressTerrainEdges(clay, map, paths, edges) {
  const clearances = map.terrain.features.filter((f) => ['bridge', 'road', 'slope'].includes(f.kind));
  const rng = random(39627);
  for (const [kind, spacing, limit] of [['coast', 5.8, 70], ['river', 4.2, 86], ['cliff', 6.9, 28]]) {
    const spans = [];
    let length = 0;
    for (const { a, b, kind: edgeKind } of edges) {
      if (kind !== edgeKind) continue;
      const size = Math.hypot(b.x - a.x, b.z - a.z);
      if (size < 1e-6) continue;
      length += size;
      spans.push({ a, b, size, end: length });
    }
    const count = Math.min(limit, Math.round(length / spacing));
    const occupied = [];
    let index = 0;
    for (let i = 0; i < count; i++) {
      const distance = ((i + rng()) / count) * length;
      while (distance > spans[index].end) index++;
      const { a, b, size, end } = spans[index];
      const t = 1 - (end - distance) / size;
      const p = {
        kind, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t),
        u: mix(a.u, b.u, t), v: mix(a.v, b.v, t), lower: mix(a.lower, b.lower, t),
        nx: mix(a.nx, b.nx, t), nz: mix(a.nz, b.nz, t),
        bankWidth: Math.min(a.bankWidth ?? Infinity, b.bankWidth ?? Infinity),
      };
      if (Math.hypot(p.nx, p.nz) < 0.4
        || clearances.some((f) => Math.abs(f.x - p.x) < f.width / 2 + 1 && Math.abs(f.z - p.z) < f.depth / 2 + 1)
        || onPlazaPath(paths, p.x, p.z, 0.85)
        || map.placements.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 1.45)
        || occupied.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.6)) continue;
      occupied.push(p);
      const tx = (b.x - a.x) / size;
      const tz = (b.z - a.z) / size;
      if (kind === 'river' && coastWeight(map, p) < 0.58) dressRiver(clay, map, p, tx, tz, rng);
      else dressDry(clay, map, p, tx, tz, rng);
    }
  }
}
