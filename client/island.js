import * as T from 'three';
import { groundHeight, reachesWater } from '../content/terrain.js';
import { dressPlank } from './bridge-planks.js';
import { Clay, random } from './geometry.js';
import { addTerrainFaces, coastWeight } from './terrain-faces.js';
import { dressTerrainEdges } from './terrain-edge-dressing.js';
import { addIslandWater } from './island-water.js';
import { sampleBeaches } from './beach.js';

// Vary the width of the verge continuously in world metres, including where
// two authored features meet. Grass grows close to inland water, while sand
// reaches further up the bank near the open coast.
function vergeWidth(point, cliff, coast) {
  const variation = 1 + 0.23 * Math.sin(point.x * 1.12 + point.z * 0.73)
    + 0.14 * Math.sin(point.z * 1.91 - point.x * 0.44);
  return variation * (cliff ? 0.26 : 0.41 + 0.73 * coast);
}

export function paintBanks(ctx, map, edges, mask) {
  // A single translucent wash avoids antialiasing seams between separate
  // canvas polygons. Each texel takes the strongest nearby edge colour.
  const spanX = map.width + 4, spanZ = map.depth + 4;
  const density = Math.min(22, 2048 / Math.max(spanX, spanZ));
  const layer = document.createElement('canvas');
  layer.width = Math.ceil(spanX * density);
  layer.height = Math.ceil(spanZ * density);
  const scaleX = layer.width / spanX, scaleZ = layer.height / spanZ;
  const brush = layer.getContext('2d');
  const pixels = brush.createImageData(layer.width, layer.height);
  const data = pixels.data;
  const rng = random(1369);
  const flecks = [];

  sampleBeaches(map, spanX, spanZ, layer.width, layer.height, (index, elevation, x, z) => {
    const grain = Math.sin(x * 2.1 + z * 1.4) * 0.025 + Math.sin(x * 0.83 - z * 1.7) * 0.04;
    const dry = T.MathUtils.smoothstep(elevation + grain, -0.05, 0.28);
    const cover = 1 - T.MathUtils.smoothstep(elevation + grain, 0.34, 0.65);
    const i = index * 4;
    data[i] = 192 + 44 * dry;
    data[i + 1] = 173 + 39 * dry;
    data[i + 2] = 137 + 27 * dry;
    data[i + 3] = 255 * cover;
  });

  for (const { kind, a, b } of edges) {
    const cliff = kind === 'cliff';
    const coastA = cliff ? 0 : coastWeight(map, a), coastB = cliff ? 0 : coastWeight(map, b);
    const wa = vergeWidth(a, cliff, coastA), wb = vergeWidth(b, cliff, coastB);
    const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
    if (length2 < 1e-14) continue;
    const radius = Math.max(wa, wb);
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - radius + spanX / 2) * scaleX));
    const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - radius + spanZ / 2) * scaleZ));
    const x1 = Math.min(layer.width, Math.ceil((Math.max(a.x, b.x) + radius + spanX / 2) * scaleX));
    const z1 = Math.min(layer.height, Math.ceil((Math.max(a.z, b.z) + radius + spanZ / 2) * scaleZ));
    for (let row = z0; row < z1; row++) {
      const z = (row + 0.5) / scaleZ - spanZ / 2 - a.z;
      for (let col = x0; col < x1; col++) {
        const x = (col + 0.5) / scaleX - spanX / 2 - a.x;
        const t = T.MathUtils.clamp((x * dx + z * dz) / length2, 0, 1);
        const width = wa + t * (wb - wa);
        const distance = Math.hypot(x - dx * t, z - dz * t);
        const alpha = Math.round(255 * (1 - T.MathUtils.smoothstep(distance / width, 0.15, 1)));
        const i = (row * layer.width + col) * 4;
        if (alpha <= data[i + 3]) continue;
        const coast = coastA + t * (coastB - coastA);
        // Short turf at the cliff, sage beside fresh water, dry sand at sea.
        data[i] = cliff ? 158 : 167 + coast * 70;
        data[i + 1] = cliff ? 190 : 189 + coast * 23;
        data[i + 2] = cliff ? 124 : 129 + coast * 32;
        data[i + 3] = alpha;
      }
    }

    const expected = Math.sqrt(length2) * (cliff ? 2 : 8) * (wa + wb) / 2 * Math.min(1, density / 16);
    const count = Math.floor(expected + rng());
    for (let i = 0; i < count; i++) {
      const t = rng(), across = rng(), reach = across * (wa + (wb - wa) * t);
      const x = a.x + dx * t - (a.nx + (b.nx - a.nx) * t) * reach;
      const z = a.z + dz * t - (a.nz + (b.nz - a.nz) * t) * reach;
      const coast = coastA + t * (coastB - coastA);
      const color = across > 0.64 ? '#95ad708c' : coast > 0.5 ? '#f7e4b9b0' : '#c7d49ba8';
      flecks.push({ x, z, color, rx: 0.023 + rng() * 0.04, rz: 0.012 + rng() * 0.015, angle: rng() * Math.PI });
    }
  }
  brush.putImageData(pixels, 0, 0);
  ctx.drawImage(layer, -spanX / 2, -spanZ / 2, spanX, spanZ);
  // Reuse the verge's opacity to blend turf into fine grit at the bank.
  brush.globalCompositeOperation = 'source-in';
  brush.fillStyle = '#f00';
  brush.fillRect(0, 0, layer.width, layer.height);
  mask.drawImage(layer, -spanX / 2, -spanZ / 2, spanX, spanZ);
  for (const { x, z, color, rx, rz, angle } of flecks) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, z, rx, rz, angle, 0, 2 * Math.PI);
    ctx.fill();
  }
}

function addGround(scene, top, material, span) {
  const positions = new Float32Array(top.length * 9);
  const uvs = new Float32Array(top.length * 6);
  let vertex = 0;
  for (const triangle of top) {
    for (const { x, y, z } of triangle) {
      positions[vertex * 3] = x;
      positions[vertex * 3 + 1] = y;
      positions[vertex * 3 + 2] = z;
      uvs[vertex * 2] = 0.5 + x / span;
      uvs[vertex * 2 + 1] = 0.5 - z / span;
      vertex++;
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}

function bridge(builder, f, map) {
  const eastWest = f.width >= f.depth;
  const length = eastWest ? f.width : f.depth,
    width = eastWest ? f.depth : f.width;
  const y = map.terrain.baseHeight;
  const point = (along, dy, across) => [
    f.x + (eastWest ? along : across),
    y + dy,
    f.z + (eastWest ? across : along),
  ];
  const box = (along, dy, across, a, h, c, color, bevel = 0) =>
    builder.box(point(along, dy, across), eastWest ? [a, h, c] : [c, h, a], color, bevel);
  const n = Math.max(2, Math.min(150, Math.ceil(length / 0.245))),
    pitch = length / n;
  const plank = ['#b48659', '#c69a68', '#c39462', '#b98a5d', '#ca9b68'];
  const rng = random(2703);
  for (let i = 0; i < n; i++) {
    const along = -length / 2 + pitch * (i + 0.5);
    box(along, -0.045, 0, pitch * 0.974, 0.12, width, plank[i % 5], 0.035);
    dressPlank(builder, point, along, 0.015, pitch, width, eastWest, rng);
  }
  for (const side of [-1, 1]) {
    const rail = side * (width / 2 - 0.065);
    box(0, -0.17, rail, length, 0.23, 0.15, '#896449', 0.02);
    box(0, 0.5, rail, length, 0.105, 0.12, '#c39668', 0.045);
    box(0, 0.25, rail, length, 0.068, 0.074, '#a67a51', 0.04);
    const intervals = Math.max(1, Math.min(64, Math.ceil(length / 1.65)));
    for (let i = 0; i <= intervals; i++) {
      const along = (i / intervals - 0.5) * Math.max(0, length - 0.16);
      box(along, 0.065, rail, 0.16, 1.05, 0.16, '#ad8057', 0.07);
      box(along, 0.59, rail, 0.2, 0.095, 0.2, '#dcc39b', 0.08);
      box(along, 0.42, rail, 0.17, 0.065, 0.17, '#8c6749', 0.02);
    }
  }
}

function slopeStones(builder, slope, map) {
  const alongZ = slope.uphill === 'north' || slope.uphill === 'south';
  const run = alongZ ? slope.depth : slope.width;
  const across = Math.min(1.2, (alongZ ? slope.width : slope.depth) * 0.72);
  const count = Math.max(2, Math.min(40, Math.floor(run / 0.62)));
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.6) / count - 0.5) * run;
    const x = slope.x + (alongZ ? 0 : a),
      z = slope.z + (alongZ ? a : 0);
    const y = groundHeight(map, x, z) + 0.024;
    const offset = i % 2 === 0 ? 0.04 : -0.05;
    for (const side of [-1, 1]) {
      const half = side < 0 ? 0.47 + offset : 0.47 - offset;
      const lateral = (side * (1 - half) * across) / 2;
      const width = half * across,
        depth = Math.min(0.16, (run / count) * 0.35);
      builder.box(
        [x + (alongZ ? lateral : 0), y, z + (alongZ ? 0 : lateral)],
        alongZ ? [width, 0.075, depth] : [depth, 0.075, width],
        (i + side) % 3 ? '#bea98a' : '#cab89c',
        0.14,
        [0, side * 0.025, 0],
      );
    }
  }
}

function addIslandDetails(scene, map, paths, edges) {
  const b = new Clay();
  for (const f of map.terrain.features) {
    if (f.kind === 'slope' && !reachesWater(f, map.terrain)) slopeStones(b, f, map);
    if (f.kind === 'bridge') bridge(b, f, map);
  }
  dressTerrainEdges(b, map, paths, edges);
  b.finish(scene);
}

export function buildIsland(scene, map, paths, material, textureSpan, { top, edges, xs, zs }, skyUniforms) {
  const waterTime = { value: 0 };
  addGround(scene, top, material, textureSpan);
  addTerrainFaces(scene, map, edges, waterTime);
  const { updateWader, setPlanarReflections, reflectionPasses } = addIslandWater(scene, map, edges, xs, zs, waterTime, skyUniforms);
  addIslandDetails(scene, map, paths, edges);
  return {
    updateWater(time, wader) {
      waterTime.value = time;
      updateWader(wader);
    },
    setPlanarReflections,
    reflectionPasses,
  };
}
