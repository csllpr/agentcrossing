import * as T from 'three';
import { Clay, group, random } from './geometry.js';

export function lighting(scene) {
  scene.add(new T.HemisphereLight(0xe8f2ff, 0xc6d4c3, 1.54));
  const sun = new T.DirectionalLight(0xfff3e5, 2.28);
  sun.position.set(-9, 16, 9);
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
function meadow(map) {
  const size = Math.max(map.width, map.depth) + 24,
    rng = random(15),
    can = document.createElement('canvas');
  can.width = can.height = 1536;
  const ctx = can.getContext('2d');
  ctx.scale(1536 / size, 1536 / size);
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = '#aaca80';
  ctx.fillRect(-size / 2, -size / 2, size, size);
  for (let i = 0; i < 5200; i++) {
    const x = (rng() - 0.5) * size,
      z = (rng() - 0.5) * size,
      s = 0.025 + rng() * 0.13;
    ctx.fillStyle = ['#a3c77d', '#b3ce83', '#a1c77b', '#b1cf86'][i % 4];
    ctx.beginPath();
    ctx.moveTo(x - s, z + s * 0.62);
    ctx.quadraticCurveTo(x + s * 0.15, z - s * 1.1, x + s, z + s * 0.7);
    ctx.fill();
  }
  // The central plaza footpath curves across the green, with an approach to the cottage door.
  function trail(points, w) {
    for (const [bias, color] of [
      [0.17, '#a7bd79'],
      [0.09, '#c5bf89'],
      [0, '#e5cb99'],
    ]) {
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      ctx.bezierCurveTo(...points[1], ...points[2], ...points[3]);
      ctx.lineWidth = w + bias;
      ctx.lineCap = 'round';
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
  trail(
    [
      [-size / 2, 4.2],
      [-4, 4.8],
      [4, -0.5],
      [size / 2, -0.8],
    ],
    2.8,
  );
  const house = map.placements.find((p) => p.assetId === 'house');
  if (house) {
    const x = house.x - 0.22,
      z = house.z + 1.5;
    trail(
      [
        [x, z],
        [x, z + 1.75],
        [x - 0.16, 2.7],
        [x + 0.9, 2.7],
      ],
      1.33,
    );
  }
  const soil = ctx.getImageData(0, 0, 1536, 1536);
  for (let i = 0; i < 12000; i++) {
    const x = rng() * size,
      z = rng() * size;
    if (soil.data[(Math.floor((x / size) * 1536) + Math.floor((z / size) * 1536) * 1536) * 4] !== 229)
      continue;
    ctx.fillStyle = i % 3 === 1 ? '#dcc290' : '#edd7ac';
    ctx.beginPath();
    ctx.ellipse(
      x - size / 2,
      z - size / 2,
      0.026 + rng() * 0.058,
      0.012 + rng() * 0.033,
      rng() * 3,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  const tex = new T.CanvasTexture(can);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const ground = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshLambertMaterial({ map: tex }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  return ground;
}
export function landscape(scene, map) {
  scene.background = new T.Color('#bfdfda');
  scene.fog = new T.Fog('#cfe3da', 34, 67);
  scene.add(meadow(map));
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
      );
    }
  }
  for (let i = 0; i < 11; i++) {
    const x = -52 + i * 10 + rng() * 3;
    b.ball(
      [x, -0.74, -d - 25 - rng() * 7],
      [8 + rng() * 6, 4 + rng() * 4, 8],
      ['#91b5a4', '#a2c1ab', '#90b4a2'][i % 3],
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
  function clump(x, z, s) {
    for (let j = 0; j < 4; j++) {
      const a = j * 1.66;
      b.ball(
        [x + 0.09 * Math.sin(a) * s, 0.096 * s, z + 0.08 * Math.cos(a) * s],
        [0.042 * s, 0.137 * s, 0.047 * s],
        j % 2 ? '#85a669' : '#96b675',
        [0.45 * Math.cos(a), 0, -0.6 * Math.sin(a)],
        8,
      );
    }
  }
  for (let i = 0; i < 150; i++) {
    const x = (rng() - 0.5) * (map.width + 9),
      z = (rng() - 0.5) * (map.depth + 9);
    if (z > -0.8 && z < 5) continue;
    clump(x, z, 0.56 + rng() * 0.55);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const x = side * (w + 1 + rng() * 2),
        z = -d + i * 1.36;
      if (z > 0.3 && z < 5) continue;
      b.ball([x, 0.29, z], [0.82 + rng() * 0.4, 0.63 + rng() * 0.5, 0.88], i % 2 ? '#91b671' : '#83a96a');
    }
  }
  const surround = group(scene);
  b.finish(surround);
}
