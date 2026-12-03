import * as T from 'three';
import { containsFeature, groundHeight, surfaceAt } from '../content/terrain.js';
import { onPlazaPath } from '../content/plaza-paths.js';
import { Clay, random, surface } from './geometry.js';

// Put vertices on authored edges. Adjacent patches can meet at different heights,
// so a ramp can join a terrace at the top while its sides remain vertical bluffs.
function divisions(map, axis, extent) {
  const half = extent / 2;
  const count = Math.min(48, Math.ceil(extent / 1.1));
  const edges = new Set(Array.from({ length: count + 1 }, (_, i) => -half + (i * extent) / count));
  const size = axis === 'x' ? 'width' : 'depth';
  for (const f of map.terrain.features) {
    if (['height', 'slope', 'river'].includes(f.kind)) {
      edges.add(Math.max(-half, f[axis] - f[size] / 2));
      edges.add(Math.min(half, f[axis] + f[size] / 2));
    }
  }
  return [...edges].sort((a, b) => a - b);
}

function buffers() {
  return { positions: [], colors: [], uvs: [] };
}

function quad(batch, vertices, color, textureSpan) {
  const tint = new T.Color(color);
  for (const i of [0, 1, 2, 0, 2, 3]) {
    const [x, y, z] = vertices[i];
    batch.positions.push(x, y, z);
    batch.colors.push(tint.r, tint.g, tint.b);
    if (textureSpan) batch.uvs.push(0.5 + x / textureSpan, 0.5 - z / textureSpan);
  }
}

function addMesh(scene, batch, material, castShadow = true) {
  if (!batch.positions.length) return;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(batch.positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(batch.colors, 3));
  if (batch.uvs.length) geometry.setAttribute('uv', new T.Float32BufferAttribute(batch.uvs, 2));
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Sample just inside each side of a shared edge. A point exactly on that
// edge belongs to both touching records, while each rendered face is one-sided.
const inset = (v, center) => v + (center - v) * 0.000001;
const swell = (x, z) => 0.5 + 0.27 * Math.sin(x * 1.7 + z * 0.91) + 0.23 * Math.sin(z * 2.1 - x * 0.64);

// The walkable shoreline is the authored rectangle. Inside that outline,
// overlapping strips of sandy soil, pebbles and turf soften its colour edge.
export function paintBanks(ctx, map) {
  const rng = random(1369);
  function shore(x, z, endX, endZ, nx, nz, width) {
    const length = Math.hypot(endX - x, endZ - z);
    const steps = Math.max(1, Math.min(400, Math.ceil(length / 0.22)));
    const tx = (endX - x) / length,
      tz = (endZ - z) / length;
    for (const [factor, color] of [
      [1.0, '#b9c68b'],
      [0.84, '#c7c689'],
      [0.69, '#e4ce99'],
      [0.36, '#efdbad'],
    ]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - nx * 0.12, z - nz * 0.12);
      for (let i = 0; i <= steps; i++) {
        const u = (length * i) / steps;
        const xx = x + tx * u,
          zz = z + tz * u;
        const offset = width * factor * (0.56 + 0.8 * swell(xx * 0.71, zz * 0.8) + 0.12 * Math.sin(u * 6));
        ctx.lineTo(xx + nx * offset, zz + nz * offset);
      }
      ctx.lineTo(endX - nx * 0.12, endZ - nz * 0.12);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < Math.min(650, length * 12); i++) {
      const u = rng() * length,
        v = width * (0.02 + 0.59 * rng());
      const xx = x + tx * u + nx * v,
        zz = z + tz * u + nz * v;
      ctx.fillStyle = i % 3 === 0 ? '#c6b17e' : '#f3deac';
      ctx.beginPath();
      ctx.ellipse(xx, zz, 0.018 + 0.047 * rng(), 0.013 + 0.021 * rng(), u, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  const w = map.width / 2,
    d = map.depth / 2;
  shore(-w, -d, w, -d, 0, 1, 0.95);
  shore(w, d, -w, d, 0, -1, 1.1);
  shore(-w, d, -w, -d, 1, 0, 1);
  shore(w, -d, w, d, -1, 0, 1);
  for (const f of map.terrain.features) {
    if (f.kind !== 'river') continue;
    const x = f.x - f.width / 2,
      z = f.z - f.depth / 2;
    shore(x, z, x, z + f.depth, -1, 0, 0.42);
    shore(x + f.width, z + f.depth, x + f.width, z, 1, 0, 0.42);
    shore(x + f.width, z, x, z, 0, -1, 0.36);
    shore(x, z + f.depth, x + f.width, z + f.depth, 0, 1, 0.36);
  }
}

function relief(scene, map, texture, span, waterTime) {
  const xs = divisions(map, 'x', map.width);
  const zs = divisions(map, 'z', map.depth);
  const rivers = map.terrain.features.filter((f) => f.kind === 'river');
  const wet = (x, z) =>
    Math.abs(x) > map.width / 2 ||
    Math.abs(z) > map.depth / 2 ||
    rivers.some((f) => containsFeature(f, x, z));
  const { seaLevel } = map.terrain;
  const top = buffers(),
    banks = buffers(),
    foam = buffers();

  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < zs.length; j++) {
      const [l, r] = [xs[i - 1], xs[i]],
        [n, s] = [zs[j - 1], zs[j]];
      if (r - l < 1e-7 || s - n < 1e-7) continue;
      const cx = (l + r) / 2,
        cz = (n + s) / 2;
      if (wet(cx, cz)) continue;
      const corners = [
        [l, n],
        [l, s],
        [r, s],
        [r, n],
      ].map(([x, z]) => [x, groundHeight(map, inset(x, cx), inset(z, cz)), z]);
      const rise = groundHeight(map, cx, cz) - map.terrain.baseHeight;
      quad(top, corners, rise > 0.03 ? '#f8fee6' : '#ffffff', span);

      const normals = [
        [-1, 0],
        [0, 1],
        [1, 0],
        [0, -1],
      ];
      for (let k = 0; k < 4; k++) {
        const a = corners[k],
          b = corners[(k + 1) % 4],
          [dx, dz] = normals[k];
        const otherX = (a[0] + b[0]) / 2 + dx * 1e-5,
          otherZ = (a[2] + b[2]) / 2 + dz * 1e-5;
        const waterside = wet(otherX, otherZ);
        const lower = [a, b].map(([x, y, z]) =>
          waterside
            ? seaLevel - 0.08
            : Math.min(y, groundHeight(map, inset(x, otherX) + dx * 1e-5, inset(z, otherZ) + dz * 1e-5)),
        );
        if (a[1] - lower[0] < 0.0001 && b[1] - lower[1] < 0.0001) continue;

        const coast = Math.abs(otherX) > map.width / 2 || Math.abs(otherZ) > map.depth / 2;
        // Each strip follows the natural ledge between turf and exposed soil.
        // Sand fans out towards the tide at the foot of the island.
        const bedrock = [a, b].map(([x, y, z], idx) => {
          const depth = y - lower[idx];
          const width = waterside ? (coast ? 0.66 : 0.12) * (0.8 + 0.45 * swell(x, z)) : 0;
          return [
            [x, y, z],
            [x + dx * 0.025, y - Math.min(0.095, depth * 0.14), z + dz * 0.025],
            [x, y - depth * (0.43 + 0.105 * swell(x, z)), z],
            [x + dx * width * 0.38, y - depth * 0.82, z + dz * width * 0.38],
            [x + dx * width, lower[idx], z + dz * width],
          ];
        });
        const palette = [
          '#8ea866',
          '#c5a574',
          waterside ? '#c9aa77' : '#b59870',
          waterside ? '#e6cda2' : '#b8a07d',
        ];
        for (let row = 0; row < palette.length; row++) {
          quad(
            banks,
            [bedrock[0][row], bedrock[0][row + 1], bedrock[1][row + 1], bedrock[1][row]],
            palette[row],
          );
        }
        if (waterside) {
          const lines = [a, b].map(([x, , z]) => {
            const spread = (coast ? 0.72 : 0.14) * (0.83 + 0.43 * swell(x, z));
            return [spread * 0.83, spread + (coast ? 0.29 : 0.11)].map((d) => [
              x + dx * d,
              seaLevel + 0.018,
              z + dz * d,
            ]);
          });
          quad(foam, [lines[0][0], lines[0][1], lines[1][1], lines[1][0]], coast ? '#f0fff1' : '#d3f1df');
          // Along-bank metres and distance across the ribbon. Adjacent faces
          // share phase, even when a terrace edge splits a stretch of beach.
          const start = a[0] + a[2],
            end = b[0] + b[2];
          foam.uvs.push(start, 0, start, 1, end, 1, start, 0, end, 1, end, 0);
        }
      }
    }
  }
  addMesh(scene, top, new T.MeshLambertMaterial({ map: texture, vertexColors: true }));
  addMesh(scene, banks, surface);
  const foamMaterial = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  foamMaterial.forceSinglePass = true;
  foamMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = waterTime;
    shader.vertexShader =
      'varying vec2 swashUV;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nswashUV = uv;');
    shader.fragmentShader =
      'varying vec2 swashUV;\nuniform float waterTime;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float tide = sin(waterTime * 1.4 + swashUV.x * 0.78);
        float crest = 0.52 + 0.25 * tide;
        float ribbon = 1.0 - smoothstep(0.06, 0.30, abs(swashUV.y - crest));
        float patches = sin(swashUV.x * 2.1 - waterTime * 0.6) + 0.55 * sin(swashUV.x * 4.6);
        diffuseColor.a *= ribbon * smoothstep(-0.95, 0.45, patches) * 0.92;
      `,
      );
  };
  addMesh(scene, foam, foamMaterial, false);
}

function sea(scene, map, waterTime) {
  const { seaLevel } = map.terrain;
  const extent = Math.max(120, map.width * 3, map.depth * 3);
  const water = new T.PlaneGeometry(extent, extent, 96, 96);
  water.rotateX(-Math.PI / 2);
  // Roll only the distant ocean below the horizon. The island, river and
  // first metres of coastal water retain their authored elevations.
  const vertices = water.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const offshore = Math.max(0, -vertices.getZ(i) - map.depth / 2 - 2);
    vertices.setY(i, -0.028 * offshore * offshore);
  }
  water.computeVertexNormals();
  const colors = [];
  const shallow = new T.Color('#a1e2cf'),
    river = new T.Color('#55afaf'),
    deep = new T.Color('#4f98bd'),
    horizon = new T.Color('#c5e5e3');
  const tint = new T.Color();
  const channels = map.terrain.features.filter((f) => f.kind === 'river');
  const pos = water.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    const distance = Math.hypot(
      Math.max(0, Math.abs(x) - map.width / 2),
      Math.max(0, Math.abs(z) - map.depth / 2),
    );
    let channelDepth = 0;
    for (const f of channels) {
      const bankDistance = Math.min(f.width / 2 - Math.abs(x - f.x), f.depth / 2 - Math.abs(z - f.z));
      channelDepth = Math.max(channelDepth, bankDistance);
    }
    const offshore = Math.min(1, distance / 5) * 0.9 + 0.08 * swell(x * 0.25, z * 0.29);
    tint
      .copy(shallow)
      .lerp(river, Math.min(1, channelDepth / 1.1))
      .lerp(deep, offshore);
    const haze = T.MathUtils.smoothstep(-z - map.depth / 2, 2, 12);
    tint.lerp(horizon, haze * 0.75).toArray(colors, i * 3);
  }
  water.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  // A seamless hand-drawn water tile drifts slowly across both river mouths.
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d'),
    rng = random(481);
  ctx.fillStyle = '#d1e5e2';
  ctx.fillRect(0, 0, 512, 512);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (let i = 0; i < 100; i++) {
    const x = rng() * 512,
      z = rng() * 512,
      w = 3 + rng() * 22,
      shine = i % 7 === 0;
    ctx.strokeStyle = shine ? '#ffffff' : i % 3 === 0 ? '#bbd9d6' : '#dcece7';
    ctx.lineWidth = shine ? 3.3 : 1.9;
    for (const offset of [-512, 0, 512]) {
      ctx.beginPath();
      ctx.moveTo(x + offset - w, z);
      ctx.quadraticCurveTo(x + offset, z + 4, x + offset + w, z - 1);
      ctx.stroke();
    }
  }
  const tile = new T.CanvasTexture(canvas);
  tile.colorSpace = T.SRGBColorSpace;
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.repeat.set(extent / 9, extent / 9);
  tile.anisotropy = 4;
  const material = new T.MeshLambertMaterial({ map: tile, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = waterTime;
    // The bright strokes in the same small tile double as a sparse glint
    // mask. A crossing ripple moves them in and out of the light.
    shader.fragmentShader =
      'uniform float waterTime;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
       vec2 crossUV = vMapUv * 1.4 + vec2(0.37, -0.52) + vec2(-0.015, 0.008) * waterTime;
       float crest = smoothstep(0.79, 0.97, texture2D(map, crossUV).r);
       float glint = crest * smoothstep(-0.5, 0.7, sin(crossUV.x * 13.0 + crossUV.y * 9.0 + waterTime));
       diffuseColor.rgb += vec3(0.10, 0.19, 0.21) * glint;
      `,
      );
  };
  const mesh = new T.Mesh(water, material);
  mesh.position.y = seaLevel;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return (t) => {
    tile.offset.set(t * 0.008, t * 0.012);
  };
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
  for (let i = 0; i < n; i++) {
    box(-length / 2 + pitch * (i + 0.5), -0.045, 0, pitch * 0.974, 0.12, width, plank[i % 5], 0.035);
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

// Tiny plants, bank rushes and water-worn stones stay below ankle height on
// walking ground; taller reeds grow down the bank, outside the walking lane.
function flora(scene, map, paths) {
  const b = new Clay(),
    rng = random(712);
  const samples = Math.min(400, Math.ceil(map.width * map.depth * 0.31));
  for (let i = 0; i < samples; i++) {
    const x = (rng() - 0.5) * (map.width - 0.4),
      z = (rng() - 0.5) * (map.depth - 0.4);
    const { kind, height } = surfaceAt(map, x, z);
    if (['river', 'bridge', 'ocean', 'road'].includes(kind) || onPlazaPath(paths, x, z, 0.17)) continue;
    if (map.placements.some((p) => Math.hypot(x - p.x, z - p.z) < 1)) continue;
    const scale = 0.65 + 0.5 * rng();
    for (let j = 0; j < 3; j++) {
      const a = rng() * Math.PI * 2;
      b.ball(
        [x + 0.065 * Math.sin(a), height + 0.074 * scale, z + 0.065 * Math.cos(a)],
        [0.042, 0.11 * scale, 0.042],
        i % 3 ? '#8dae70' : '#97b76b',
        [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6],
        7,
      );
    }
    if (i % 10 === 0)
      for (const d of [-0.075, 0.075]) {
        b.ball([x + d, height + 0.134, z], [0.049, 0.047, 0.049], '#fff3bf', [], 8);
      }
  }
  for (const f of map.terrain.features) {
    if (f.kind === 'slope') slopeStones(b, f, map);
    if (f.kind === 'bridge') bridge(b, f, map);
    if (f.kind !== 'river') continue;
    const vertical = f.depth >= f.width,
      length = vertical ? f.depth : f.width,
      width = vertical ? f.width : f.depth;
    for (let i = 0; i < Math.min(100, length * 1.4); i++) {
      const along = (rng() - 0.5) * (length - 0.2),
        side = i % 2 ? 1 : -1,
        across = side * Math.max(0, width / 2 - 0.23);
      const x = f.x + (vertical ? across : along),
        z = f.z + (vertical ? along : across);
      if (surfaceAt(map, x, z).kind !== 'river') continue;
      const y = map.terrain.seaLevel;
      if (i % 3) {
        b.ball(
          [x, y + 0.045, z],
          [0.1 + rng() * 0.12, 0.09 + rng() * 0.09, 0.09 + rng() * 0.1],
          '#97a698',
          [0.2, along, 0.05],
          9,
        );
      } else {
        for (let j = 0; j < 4; j++) {
          const dx = (rng() - 0.5) * 0.18,
            dz = (rng() - 0.5) * 0.2;
          b.stick(
            [x + dx, y, z + dz],
            [x + dx * 2, y + 0.39 + rng() * 0.28, z + dz * 2],
            0.018,
            '#8caa69',
            0.006,
            5,
          );
        }
      }
    }
  }
  // Scattered shell and cobble clusters sit in the sand just above the tide.
  for (let i = 0; i < Math.min(140, (map.width + map.depth) * 0.55); i++) {
    const side = i % 4,
      along = rng() - 0.5,
      margin = 0.17 + rng() * 0.27;
    const x = side < 2 ? (side ? 1 : -1) * (map.width / 2 - margin) : along * map.width;
    const z = side < 2 ? along * map.depth : (side === 2 ? -1 : 1) * (map.depth / 2 - margin);
    if (surfaceAt(map, x, z).kind !== 'land') continue;
    for (let j = 0; j < 3; j++) {
      const xx = x + (rng() - 0.5) * 0.29,
        zz = z + (rng() - 0.5) * 0.23;
      const s = 0.07 + 0.08 * rng(),
        h = groundHeight(map, xx, zz);
      b.ball(
        [xx, h + s * 0.23, zz],
        [s * 1.4, s * 0.54, s * 0.9],
        j % 2 ? '#c8b899' : '#e1cfaa',
        [0, i, 0],
        9,
      );
    }
  }
  b.finish(scene);
}

export function buildIsland(scene, map, paths, texture, textureSpan) {
  const waterTime = { value: 0 };
  relief(scene, map, texture, textureSpan, waterTime);
  const updateSea = sea(scene, map, waterTime);
  flora(scene, map, paths);
  return (t) => {
    waterTime.value = t;
    updateSea(t);
  };
}
