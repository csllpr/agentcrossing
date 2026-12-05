import * as T from 'three';
import { plazaPaths, onPlazaPath } from '../content/plaza-paths.js';
import { Clay, group, random } from './geometry.js';
import { buildIsland, paintBanks } from './island.js';
import { groundMaterial } from './ground-material.js';
import { addMeadowClutter } from './meadow-clutter.js';
import { buildTerrainContours } from './terrain-contours.js';

export function lighting(scene) {
  scene.add(new T.HemisphereLight(0xe3f2ff, 0xd2c4ab, 1.74));
  const sun = new T.DirectionalLight(0xffedcf, 2.1);
  sun.position.set(-8, 15, 6);
  sun.shadow.radius = 3.5;
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 55 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.024;
  sun.shadow.bias = -0.00035;
  scene.add(sun);
  return sun;
}
export function rendererFor(container) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.domElement.className = 'world-canvas';
  container.prepend(renderer.domElement);
  return renderer;
}
function meadowMaterial(map, size, paths, assets, contours) {
  const rng = random(15),
    can = document.createElement('canvas');
  const density = Math.min(4, Math.max(1, (size * size) / (52 * 52)));
  can.width = can.height = Math.min(3072, Math.max(1536, Math.ceil(size * 25)));
  const ctx = can.getContext('2d');
  ctx.scale(can.width / size, can.height / size);
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = '#9dc97f';
  ctx.fillRect(-size / 2, -size / 2, size, size);
  // Broad patches and small blade clusters read at different camera distances.
  for (let i = 0; i < 190 * density; i++) {
    const x = (rng() - 0.5) * size,
      z = (rng() - 0.5) * size,
      radius = 1.2 + rng() * 3.2;
    const glow = ctx.createRadialGradient(x, z, 0, x, z, radius);
    glow.addColorStop(0, i % 2 ? 'rgba(208,220,111,.22)' : 'rgba(61,145,109,.21)');
    glow.addColorStop(1, i % 2 ? 'rgba(208,220,111,0)' : 'rgba(61,145,109,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }
  for (let i = 0; i < 2400 * density; i++) {
    const x = (rng() - 0.5) * size,
      z = (rng() - 0.5) * size;
    ctx.fillStyle = ['#91bd78', '#b1d48a', '#93c384', '#b0cd7e'][i % 4];
    for (let j = 0; j < 3; j++) {
      const px = x + rng() * 0.3,
        pz = z + rng() * 0.22,
        r = 0.045 + rng() * 0.085;
      ctx.beginPath();
      ctx.moveTo(px - r, pz + r * 0.48);
      ctx.lineTo(px + r * 0.2, pz - r);
      ctx.quadraticCurveTo(px + r * 0.65, pz, px + r, pz + r * 0.47);
      ctx.closePath();
      ctx.fill();
    }
  }
  // A low-frequency mask selects the repeating surface finish. Both canvases
  // use the exact same path geometry, including rounded cottage approaches.
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = maskCanvas.height = Math.min(1536, can.width);
  const mask = maskCanvas.getContext('2d');
  mask.scale(maskCanvas.width / size, maskCanvas.height / size);
  mask.translate(size / 2, size / 2);
  mask.fillStyle = '#000';
  mask.fillRect(-size / 2, -size / 2, size, size);
  if (contours) paintBanks(ctx, map, contours.edges, mask);
  for (const [brush, bias, color] of [
    [ctx, 0.17, '#a7bd79'],
    [ctx, 0.09, '#c5bf89'],
    [ctx, 0, '#e5cb99'],
    [mask, 0, '#f00'],
  ]) {
    brush.lineJoin = 'round';
    brush.strokeStyle = color;
    for (const { points, width, cap } of paths) {
      brush.lineCap = cap || 'round';
      brush.beginPath();
      brush.moveTo(...points[0]);
      for (const point of points.slice(1)) brush.lineTo(...point);
      brush.lineWidth = width + bias;
      brush.stroke();
    }
  }
  // Paint the shoulders once, then keep the lightest wear at each junction.
  // Crossing a second centreline gives dirt the same tone as crossing one.
  const runs = new Path2D();
  const wearStrips = [];
  for (const { points, width } of paths) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], [ex, ez] = points[i];
      const dx = z === ez ? 0 : width / 2, dz = z === ez ? width / 2 : 0;
      const rect = [Math.min(x, ex) - dx, Math.min(z, ez) - dz, Math.abs(x - ex) + dx * 2, Math.abs(z - ez) + dz * 2];
      runs.rect(...rect);
      const wear = ctx.createLinearGradient(x - dx, z - dz, x + dx, z + dz);
      wear.addColorStop(0, '#dabf8e');
      wear.addColorStop(0.32, '#e8cf9e');
      wear.addColorStop(0.65, '#e8cf9e');
      wear.addColorStop(1, '#dabf8e');
      wearStrips.push({ rect, wear });
    }
  }
  ctx.fillStyle = '#dabf8e';
  ctx.fill(runs);
  ctx.save();
  ctx.globalCompositeOperation = 'lighten';
  for (const { rect, wear } of wearStrips) {
    ctx.fillStyle = wear;
    ctx.fillRect(...rect);
  }
  ctx.restore();
  for (let i = 0; i < 12000 * density; i++) {
    const x = (rng() - 0.5) * size,
      z = (rng() - 0.5) * size;
    if (!onPlazaPath(paths, x, z, -0.09)) continue;
    ctx.fillStyle = i % 3 === 1 ? '#dcc290' : '#edd7ac';
    ctx.beginPath();
    ctx.ellipse(x, z, 0.026 + rng() * 0.058, 0.012 + rng() * 0.033, rng() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const paved = map.terrain?.features.filter((f) => f.kind === 'road' && f.surface === 'stone') || [];
  ctx.fillStyle = '#d3c6ac';
  mask.fillStyle = '#0f0';
  for (const f of paved) {
    for (const brush of [ctx, mask]) brush.fillRect(f.x - f.width / 2, f.z - f.depth / 2, f.width, f.depth);
  }
  // Static contact shading follows each occupied footprint, including edited
  // placements. It is baked once into the ground texture in world coordinates.
  for (const p of map.placements) {
    const footprint = assets.find((a) => a.id === p.assetId)?.footprint;
    if (!footprint) continue;
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate((-p.rotation * Math.PI) / 180);
    ctx.scale(footprint[0] * 0.73 + 0.22, footprint[1] * 0.73 + 0.22);
    const contact = ctx.createRadialGradient(0, 0, 0.24, 0, 0, 1);
    contact.addColorStop(0, 'rgba(76,74,56,.32)');
    contact.addColorStop(0.64, 'rgba(76,74,56,.16)');
    contact.addColorStop(1, 'rgba(76,74,56,0)');
    ctx.fillStyle = contact;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const tex = new T.CanvasTexture(can);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return groundMaterial(tex, new T.CanvasTexture(maskCanvas), size);
}
export function landscape(scene, map, assets, skyUniforms) {
  scene.background = new T.Color('#bfdfda');
  scene.fog = map.terrain ? new T.Fog('#c6e6e4', 24, 65) : new T.Fog('#cfe3da', 34, 67);
  const size = Math.max(map.width, map.depth) + 24;
  const paths = plazaPaths(map, assets, size);
  const contours = map.terrain && buildTerrainContours(map);
  const material = meadowMaterial(map, size, paths, assets, contours);
  const clearMeadow = addMeadowClutter(scene, map, assets, paths, contours?.edges);
  if (contours) return { clearMeadow, ...buildIsland(scene, map, paths, material, size, contours, skyUniforms) };
  const ground = new T.Mesh(
    new T.PlaneGeometry(size, size, 48, 48),
    material,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const b = new Clay(),
    rng = random(125),
    w = map.width / 2,
    d = map.depth / 2;
  // The boundary hedge opens at the path. Beyond it the town continues into distant orchards.
  for (let x = -w - 4; x < w + 5; x += 0.74) {
    const z = -d - 0.8 + 0.17 * Math.sin(x);
    b.ball(
      [x, 0.33 + rng() * 0.12, z],
      [0.71 + rng() * 0.2, 0.65 + rng() * 0.22, 0.61],
      ['#80a669', '#86aa6f', '#91b574'][Math.floor(rng() * 3)],
      [], 20,
    );
  }
  for (let i = 0; i < 19; i++) {
    const x = -w - 9 + (i % 12) * 3.7 + (i >= 12 ? 1.4 : 0),
      z = -d - 4 - rng() * 5 - (i >= 12 ? 3 : 0);
    const s = 0.8 + rng() * 0.55;
    b.stick([x, 0, z], [x, 2.8 * s, z], 0.21 * s, '#958164', 0.14 * s);
    for (const [xx, yy, zz, ss] of [
      [-0.52, 2.56, 0.04, 0.96],
      [0.49, 2.71, 0.1, 1.02],
      [0.04, 3.28, -0.16, 0.97],
    ]) {
      b.ball(
        [x + xx * s, yy * s, z + zz * s],
        [1.1 * s * ss, 1.03 * s * ss, s * ss],
        ['#86ae85', '#87b082', '#95b787'][i % 3],
        [], 12,
      );
    }
  }
  for (let i = 0; i < 11; i++) {
    const x = -52 + i * 10 + rng() * 3;
    b.ball(
      [x, -0.74, -d - 25 - rng() * 7],
      [8 + rng() * 6, 4 + rng() * 4, 8],
      ['#91b5a4', '#a2c1ab', '#90b4a2'][i % 3],
      [], 12,
    );
  }
  function fence(x, z, count) {
    for (let i = 0; i < count; i++) {
      const xx = x + 1.12 * i;
      b.cylinder([xx, 0.45, z], 0.105, 0.128, 0.9, '#c6a373', 8);
      b.ball([xx, 0.91, z], [0.108, 0.07, 0.108], '#dfc197', [], 8);
      if (i < count - 1)
        for (const h of [0.32, 0.66])
          b.box([xx + 0.56, h, z - 0.035], [1.15, 0.135, 0.11], '#d9b785', 0.08, [
            0,
            0,
            ((i % 2) - 0.5) * 0.017,
          ]);
    }
  }
  fence(-w - 0.5, -d + 0.06, 6);
  fence(w - 5.0, -d + 0.12, 6);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const x = side * (w + 1 + rng() * 2),
        z = -d + i * 1.36;
      if (onPlazaPath(paths, x, z, 1.25)) continue;
      b.ball([x, 0.29, z], [0.82 + rng() * 0.4, 0.63 + rng() * 0.5, 0.88], i % 2 ? '#91b671' : '#83a96a', [], 20);
    }
  }
  const surround = group(scene);
  b.finish(surround);
  return { clearMeadow };
}
