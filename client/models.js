import { finishWindows } from './building-clock.js';
import * as T from 'three';
import { COTTAGE_STEP } from '../content/plaza-paths.js';
import { Clay, group, random } from './geometry.js';
import { townHall, marketStall, parkBench, pineTree, waypost } from './town-models.js';

function cottage(r) {
  const root = group(),
    b = new Clay(),
    panes = new Clay();
  b.box([0, 0.18, 0], [4.65, 0.36, 3.62], '#ab9981', 0.065);
  b.box([0, 1.36, 0], [4.44, 2.16, 3.45], r.plaster, 0.025);
  const outline = new T.Shape();
  outline.moveTo(-2.23, 2.39);
  outline.lineTo(0, 3.92);
  outline.lineTo(2.23, 2.39);
  outline.closePath();
  const gable = new T.ExtrudeGeometry(outline, { depth: 3.43, bevelEnabled: false });
  b.piece(gable, r.plaster, [0, 0, -1.72]);
  gable.dispose();
  // Separate shingle courses give the roof a scalloped edge and uneven fired tiles.
  for (const side of [-1, 1]) {
    const angle = -side * 0.598;
    b.box([side * 1.19, 3.17, 0], [2.99, 0.18, 4.08], r.wood, 0.025, [0, 0, angle]);
    for (let row = 0; row < 5; row++) {
      const distance = 0.29 + row * 0.56;
      for (let j = 0; j < 9; j++) {
        const x = side * distance * 0.825;
        b.box(
          [x, 4.075 - distance * 0.564 + (4 - row) * 0.012, -1.86 + j * 0.465],
          [0.7, 0.14, 0.476],
          r.roof[(row * 7 + j * 3 + Math.floor(j / 3)) % 4],
          0.09,
          [0, 0, angle],
        );
      }
    }
    b.stick([0, 4.02, 2.075], [side * 2.53, 2.3, 2.075], 0.09, r.trim, 0.09);
    b.box([side * 2.13, 1.3, 1.74], [0.14, 2.06, 0.12], r.wood, 0.045);
  }
  b.cylinder([0, 4.12, 0], 0.145, 0.145, 4.22, r.roof[1], 12, [Math.PI / 2, 0, 0]);
  b.box([1.33, 3.82, -0.64], [0.53, 1.36, 0.57], '#bb7961', 0.045);
  for (const y of [3.34, 3.62, 3.9, 4.19]) b.box([1.33, y, -0.64], [0.54, 0.035, 0.58], '#dca889', 0.03);
  b.box([1.33, 4.51, -0.64], [0.71, 0.19, 0.74], r.trim, 0.07);
  b.box([1.33, 4.611, -0.64], [0.42, 0.014, 0.43], '#705649', 0.055);
  b.cylinder([0, 3.1, 1.76], 0.45, 0.45, 0.16, r.wood, 24, [Math.PI / 2, 0, 0]);
  panes.cylinder([0, 3.1, 1.86], 0.33, 0.33, 0.07, r.glass, 24, [Math.PI / 2, 0, 0]);
  b.box([0, 3.1, 1.91], [0.64, 0.065, 0.04], r.trim);
  b.box([0, 3.1, 1.91], [0.065, 0.64, 0.04], r.trim);
  const doorX = COTTAGE_STEP.x;
  b.box([doorX, 1.25, 1.77], [1.24, 2.0, 0.17], r.wood, 0.07);
  b.box([doorX, 1.24, 1.87], [1.03, 1.83, 0.12], r.door, 0.06);
  b.box([doorX, 1.6, 1.944], [0.65, 0.59, 0.03], r.trim, 0.065);
  panes.box([doorX, 1.6, 1.967], [0.55, 0.49, 0.025], r.glass, 0.045);
  b.box([doorX, 1.6, 1.985], [0.55, 0.05, 0.023], r.trim);
  b.box([doorX, 1.6, 1.988], [0.05, 0.49, 0.023], r.trim);
  b.ball([doorX + 0.35, 1.03, 1.97], [0.084, 0.084, 0.068], '#ecd286');
  b.box([doorX, 0.22, 1.99], [1.45, 0.25, 0.7], '#c8b499', 0.085);
  b.box([doorX, 0.105, COTTAGE_STEP.z], [1.68, 0.17, 0.46], '#ddd0ae', 0.085);
  for (const x of [-1.51, 1.3]) {
    b.box([x, 1.45, 1.795], [0.94, 0.96, 0.14], r.wood, 0.045);
    panes.box([x, 1.45, 1.88], [0.76, 0.77, 0.08], r.glass, 0.035);
    b.box([x, 1.45, 1.935], [0.78, 0.056, 0.04], r.trim);
    b.box([x, 1.45, 1.938], [0.056, 0.79, 0.04], r.trim);
    b.box([x, 0.95, 1.94], [1.08, 0.2, 0.33], r.wood, 0.055);
    for (let j = 0; j < 7; j++) {
      let xx = x + (j - 3) * 0.123;
      b.ball([xx, 1.08 + (j % 2) * 0.045, 2.0], [0.13, 0.12, 0.11], '#799e65');
      if (j % 2 === 0) b.ball([xx, 1.17, 2.045], [0.083, 0.07, 0.07], j % 4 ? '#eea487' : '#f4ce7e');
    }
  }
  b.box([0.58, 1.85, 1.94], [0.17, 0.26, 0.19], '#755e4d', 0.08);
  panes.box([0.58, 1.85, 2.05], [0.12, 0.16, 0.05], '#ffdf9c', 0.06);
  b.finish(root);
  finishWindows(panes, root);
  return root;
}

// One blunt, folded leaf. The shallow central ridge catches light when the
// camera orbits the orchard asset, even when the blade is only a few pixels wide.
function orchardLeaf() {
  const points = [],
    indices = [];
  const outline = [
    [-0.53, 0.008],
    [-0.39, 0.09],
    [-0.19, 0.15],
    [0.02, 0.17],
    [0.23, 0.13],
    [0.4, 0.065],
    [0.57, 0.006],
  ];
  for (const [i, [y, width]] of outline.entries()) {
    const bend = 0.075 * Math.sin(((y + 0.53) * Math.PI) / 1.1);
    const edge = -0.2 * y * y;
    const ridge = edge + width * 0.32;
    // Separate normals on either side of the midrib keep the light fold
    // readable down to gameplay size.
    points.push(bend - width, y, edge, bend, y, ridge, bend, y, ridge, bend + width, y, edge);
    if (i > 0) {
      for (const side of [0, 2]) {
        const j = (i - 1) * 4 + side;
        indices.push(j, j + 1, j + 5, j, j + 5, j + 4);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function orchardTree(r) {
  const root = group(),
    b = new Clay();
  // A continuous taper with five low root flares. Its widest ring stays in
  // the authored 1.1-metre trunk footprint.
  const profile = [
    [0.4, 0],
    [0.34, 0.16],
    [0.29, 0.48],
    [0.26, 0.96],
    [0.23, 1.4],
    [0.19, 1.85],
    [0.14, 2.43],
  ];
  const trunk = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    20,
  );
  const positions = trunk.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const flare = 1 + 0.31 * Math.max(0, Math.cos(5 * Math.atan2(z, x))) * Math.exp(-4 * y);
    positions.setXYZ(i, x * flare - 0.12 * Math.sin(2 * y), y, z * flare + 0.03 * y);
  }
  trunk.computeVertexNormals();
  b.piece(trunk, r.bark, [0, 0, 0]);
  // Short arcs follow the actual rings of the trunk, so the bark grain
  // stays flush with its bend when viewed from either side.
  const barkShade = new T.Color(r.bark).multiplyScalar(0.78);
  for (const [row, start] of [
    [2, 18],
    [2, 7],
    [3, 1],
    [3, 12],
    [4, 17],
    [4, 6],
  ]) {
    let previous;
    for (let j = 0; j < 4; j++) {
      const sector = (start + j) % 20;
      const i = sector * profile.length + row;
      const angle = (sector * Math.PI) / 10;
      const point = [
        positions.getX(i) + 0.007 * Math.sin(angle),
        positions.getY(i) + Math.sin((j * Math.PI) / 3) * 0.012,
        positions.getZ(i) + 0.007 * Math.cos(angle),
      ];
      if (previous) b.stick(previous, point, j === 1 ? 0.006 : 0.017, barkShade, j === 3 ? 0.003 : 0.017, 5);
      previous = point;
    }
  }
  trunk.dispose();
  for (const [x, y, z] of [
    [-0.91, 2.64, 0.26],
    [0.82, 2.58, 0.27],
    [0.06, 2.65, -0.81],
  ]) {
    b.stick([-0.05, 1.38, 0.03], [x, y, z], 0.17, r.bark, 0.066, 10);
  }

  // Overlapping boughs make a single rounded crown with a scalloped lower
  // edge. Each bough gets a few folded leaves on its exposed surface.
  const boughs = [
    [-0.83, 2.64, 0.18, 1.01, 0.78, 0.98, 0],
    [0.78, 2.68, 0.18, 1.04, 0.82, 1.01, 1],
    [-0.12, 2.64, 0.65, 1.05, 0.79, 0.88, 1],
    [0.02, 2.76, -0.68, 1.29, 0.87, 0.97, 0],
    [-0.53, 3.24, -0.06, 1.11, 0.9, 1.02, 2],
    [0.47, 3.33, 0.13, 1.04, 0.86, 0.99, 2],
    [-0.08, 3.68, -0.15, 0.81, 0.65, 0.88, 3],
  ];
  const leaf = orchardLeaf(),
    rng = random(587);
  const up = new T.Vector3(0, 1, 0);
  for (const [index, bough] of boughs.entries()) {
    const [x, y, z, rx, ry, rz, tone] = bough;
    b.ball([x, y, z], [rx, ry, rz], r.leaves[tone], [], 16);
    const flash = r.flashes?.[tone] ?? new T.Color(r.leaves[tone]).lerp(new T.Color('#d6dfa6'), 0.12);
    for (let j = 0; j < 16; j++) {
      const ny = -0.32 + (1.27 * (j + rng() * 0.65)) / 16;
      const angle = j * 2.4 + index * 1.76 + rng() * 0.32,
        ring = Math.sqrt(1 - ny * ny);
      const nx = ring * Math.sin(angle),
        nz = ring * Math.cos(angle);
      const centre = new T.Vector3(x + rx * nx, y + ry * ny, z + rz * nz);
      const buried = boughs.some(
        ([bx, by, bz, w, h, d], k) =>
          k !== index && Math.hypot((centre.x - bx) / w, (centre.y - by) / h, (centre.z - bz) / d) < 1.1,
      );
      if (buried) continue;
      const normal = new T.Vector3(nx / rx, ny / ry, nz / rz).normalize();
      const tangent = new T.Vector3().crossVectors(up, normal).normalize();
      const frame = new T.Matrix4().makeBasis(tangent, new T.Vector3().crossVectors(normal, tangent), normal);
      const roll = (j % 2 ? -1 : 1) * (0.75 + rng() * 0.6);
      const scale = 0.4 + rng() * 0.18;
      const q = new T.Quaternion().setFromRotationMatrix(frame.multiply(new T.Matrix4().makeRotationZ(roll)));
      centre.addScaledVector(normal, 0.012);
      b.piece(leaf, flash, centre.toArray(), [scale, scale, scale], [], q);
      if ((index + j) % 3 === 0) {
        const small = scale * 0.66;
        const twin = q
          .clone()
          .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), roll > 0 ? -1.2 : 1.2));
        const fork = centre
          .clone()
          .addScaledVector(up.clone().applyQuaternion(q), -scale * 0.35)
          .addScaledVector(up.clone().applyQuaternion(twin), small * 0.45);
        b.piece(leaf, flash, fork.toArray(), [small, small, small], [], twin);
      }
    }
  }
  leaf.dispose();

  // Hang fruit outside the foliage so its shape reads from the ground. A
  // short stem enters the canopy and a dark calyx defines the top of the fruit.
  for (const [x, y, z] of [
    [-1.32, 2.57, 1.09],
    [0.91, 2.34, 1.15],
    [0.34, 3.51, 1.12],
    [-0.53, 2.65, -1.6],
    [1.75, 2.79, 0.25],
  ]) {
    b.stick([x, y + 0.09, z], [x + 0.055, y + 0.33, z - 0.055], 0.026, r.bark, 0.018);
    b.ball([x, y, z], [0.226, 0.213, 0.22], r.fruit, [], 12);
    b.ball([x + 0.012, y + 0.2, z], [0.057, 0.023, 0.051], '#83934f', [], 8);
    b.ball([x + 0.105, y + 0.24, z + 0.01], [0.134, 0.032, 0.057], r.leaves[1], [0.12, 0, 0.38], 8);
  }
  b.finish(root);
  return root;
}

function can(r) {
  const root = group(),
    b = new Clay();
  b.cylinder([0, 0.27, 0], 0.265, 0.22, 0.49, r.metal, 20);
  b.ring([0, 0.515, 0], 0.255, 0.029, r.rim);
  b.cylinder([0, 0.501, 0], 0.236, 0.236, 0.013, r.inside, 20);
  b.ring([0, 0.06, 0], 0.215, 0.025, r.rim);
  b.curve(
    [
      [-0.17, 0.17, 0],
      [-0.38, 0.19, 0],
      [-0.415, 0.45, 0],
      [-0.19, 0.59, 0],
      [-0.09, 0.5, 0],
    ],
    0.046,
    r.metal,
  );
  b.stick([0.13, 0.15, 0.02], [0.56, 0.51, 0.02], 0.085, r.metal, 0.051, 12);
  b.stick([0.51, 0.47, 0.02], [0.61, 0.56, 0.02], 0.055, r.rim, 0.116, 16);
  const enamel = b.finish(root);
  enamel.material = new T.MeshPhongMaterial({ vertexColors: true, specular: '#747e78', shininess: 34 });
  return root;
}

function flowers(r) {
  const root = group(),
    b = new Clay(),
    soil = new Clay(),
    wet = new Clay();
  b.box([0, 0.092, 0], [2.58, 0.18, 1.56], r.wood, 0.05);
  soil.box([0, 0.186, 0], [2.44, 0.09, 1.43], r.soil, 0.09);
  wet.box([0, 0.186, 0], [2.44, 0.09, 1.43], r.wetSoil, 0.09);
  const rng = random(10);
  for (let j = 0; j < 24; j++) {
    const x = (rng() - 0.5) * 2.19,
      z = (rng() - 0.5) * 1.12;
    soil.ball([x, 0.233, z], [0.065, 0.012, 0.039], '#cb9b68');
    wet.ball([x, 0.233, z], [0.085, 0.012, 0.043], '#8b9990');
  }
  for (let i = 0; i < 12; i++) {
    const x = ((i % 4) - 1.5) * 0.58 + (rng() - 0.5) * 0.18,
      z = (Math.floor(i / 4) - 1) * 0.47 + (rng() - 0.5) * 0.15;
    const h = 0.43 + rng() * 0.32;
    b.stick([x, 0.2, z], [x + 0.02, h, z], 0.026, r.leaf);
    b.ball([x - 0.056, 0.34, z], [0.068, 0.16, 0.045], r.leaf, [0.13, 0.12, 0.64]);
    b.ball([x + 0.067, 0.37, z + 0.03], [0.069, 0.15, 0.044], '#8ba569', [0.2, 0, -0.65]);
    for (let j = 0; j < 5; j++) {
      const a = (j * 2 * Math.PI) / 5 + i;
      b.ball(
        [x + 0.098 * Math.cos(a), h + Math.sin(a) * 0.037, z + 0.089 * Math.sin(a)],
        [0.102, 0.058, 0.079],
        r.petals[i % 4],
        [0.25, -a, 0.12],
        10,
      );
    }
    b.ball([x, h + 0.041, z + 0.008], [0.067, 0.045, 0.066], '#edbb53', [], 10);
  }
  b.finish(root);
  const dryPart = soil.finish(root),
    wetPart = wet.finish(root);
  wetPart.visible = false;
  root.userData.setWet = (val) => {
    dryPart.visible = !val;
    wetPart.visible = !!val;
  };
  return root;
}

function tabby(r) {
  const root = group(),
    body = group(root),
    b = new Clay();
  b.ball([0, 0.77, 0], [0.37, 0.46, 0.31], r.cream);
  b.cylinder([0, 0.71, 0], 0.285, 0.372, 0.48, r.apron, 18);
  b.box([0, 0.76, 0.285], [0.24, 0.15, 0.045], r.pocket, 0.13);
  for (const x of [-0.165, 0.165]) {
    b.box([x, 1, 0.245], [0.08, 0.27, 0.07], r.apron, 0.13, [0.23, 0, 0]);
    b.ball([x, 0.91, 0.298], [0.036, 0.036, 0.021], '#f2c776');
  }
  b.ball([0, 1.13, 0], [0.33, 0.12, 0.3], r.scarf);
  b.ball([0.19, 1.09, 0.25], [0.086, 0.14, 0.04], r.scarf, [0, 0, 0.6]);
  b.ball([0, 1.48, 0.015], [0.51, 0.43, 0.427], r.fur);
  for (const side of [-1, 1]) {
    const x = side * 0.32;
    b.cylinder([x, 1.875, 0], 0.018, 0.237, 0.45, r.fur, 3, [0, Math.PI / 2, side * -0.19]);
    b.cylinder([x, 1.87, 0.135], 0.01, 0.143, 0.26, '#d58e80', 3, [0, Math.PI / 2, side * -0.19]);
    b.ball([side * 0.221, 1.514, 0.405], [0.046, 0.069, 0.025], '#4e463d', [0, side * 0.4, 0]);
    b.ball([side * 0.219 - 0.008, 1.54, 0.429], [0.012, 0.016, 0.009], '#fff3d4');
    b.ball([side * 0.318, 1.41, 0.34], [0.084, 0.034, 0.017], '#e59078', [0, side * 0.52, 0]);
    b.ball([side * 0.115, 1.375, 0.396], [0.147, 0.114, 0.084], r.cream);
    for (let j = 0; j < 2; j++)
      b.stick(
        [side * 0.34, 1.4 + j * 0.055, 0.356],
        [side * 0.486, 1.38 + j * 0.077, 0.307],
        0.011,
        r.stripes,
        0.006,
      );
    b.ball([side * 0.18, 1.753, 0.323], [0.049, 0.088, 0.017], r.stripes, [-0.55, side * 0.22, side * 0.29]);
  }
  b.ball([0, 1.417, 0.477], [0.063, 0.043, 0.04], '#9d6355');
  b.curve(
    [
      [-0.062, 1.34, 0.464],
      [0, 1.319, 0.477],
      [0.055, 1.343, 0.466],
    ],
    0.009,
    '#8f6a55',
  );
  b.curve(
    [
      [0, 0.6, -0.21],
      [0.21, 0.55, -0.49],
      [0.37, 0.82, -0.6],
      [0.34, 0.99, -0.57],
    ],
    0.088,
    r.fur,
  );
  b.ball([0.34, 0.99, -0.57], [0.09, 0.095, 0.087], r.stripes);
  b.finish(body);
  const legs = [],
    arms = [];
  for (const s of [-1, 1]) {
    const leg = group(body, [s * 0.155, 0.48, 0]),
      l = new Clay();
    l.ball([0, -0.165, 0.026], [0.118, 0.215, 0.137], r.fur);
    l.ball([0, -0.31, 0.055], [0.133, 0.129, 0.166], r.cream);
    l.finish(leg);
    legs.push(leg);
    const arm = group(body, [s * 0.327, 0.94, 0.02]),
      a = new Clay();
    a.ball([s * 0.035, -0.14, 0.05], [0.108, 0.202, 0.109], r.fur, [0.24, 0, s * 0.19]);
    a.ball([s * 0.056, -0.267, 0.097], [0.093, 0.1, 0.091], r.cream);
    a.finish(arm);
    arms.push(arm);
  }
  const grip = group(arms[0], [-0.18, -0.62, 0.21]);
  grip.rotation.y = -Math.PI / 2;
  root.userData = { body, legs, arms, grip };
  return root;
}

function villager(r) {
  const root = group(),
    body = group(root),
    b = new Clay();
  b.ball([0, 0.78, 0], [0.31, 0.385, 0.237], r.shirt);
  b.box([-0.131, 0.8, 0.218], [0.131, 0.12, 0.025], '#89a4b2', 0.09);
  for (let i = 0; i < 3; i++) b.ball([0, 0.99 - i * 0.099, 0.236], [0.022, 0.021, 0.012], '#dfd8bc');
  b.ball([0, 1.357, 0.01], [0.374, 0.384, 0.322], r.skin);
  for (const s of [-1, 1]) {
    b.ball([s * 0.356, 1.36, -0.002], [0.081, 0.104, 0.075], r.skin);
    b.ball([s * 0.133, 1.394, 0.306], [0.038, 0.048, 0.021], '#544943');
    b.ball([s * 0.205, 1.3, 0.274], [0.058, 0.025, 0.018], '#da9d88', [0, s * 0.35, 0]);
  }
  b.ball([0, 1.32, 0.33], [0.053, 0.055, 0.047], r.skin);
  b.curve(
    [
      [-0.047, 1.237, 0.314],
      [0, 1.229, 0.323],
      [0.044, 1.239, 0.314],
    ],
    0.008,
    '#986c5b',
  );
  b.ball([0, 1.54, -0.057], [0.387, 0.244, 0.33], r.hair);
  for (let i = 0; i < 8; i++) {
    let a = 0.73 + i * 0.7;
    b.ball(
      [0.312 * Math.sin(a), 1.444 + (Math.cos(a) > 0.2 ? 0.08 : 0), 0.247 * Math.cos(a)],
      [0.103, 0.16, 0.103],
      r.hair,
      [0.07, 0, 0.34],
    );
  }
  b.ball([0, 1.67, -0.03], [0.435, 0.072, 0.39], r.hat, [0, 0, -0.055]);
  b.ball([0, 1.746, -0.044], [0.331, 0.161, 0.29], r.hat, [0, 0, -0.055]);
  b.cylinder([0, 1.701, -0.041], 0.315, 0.323, 0.053, '#a8784c', 24, [0.03, 0, -0.055]);
  for (const s of [-1, 1]) b.ball([s * 0.13, 0.49, 0.0], [0.134, 0.173, 0.171], r.pants);
  b.finish(body);
  const legs = [],
    arms = [];
  for (const s of [-1, 1]) {
    const leg = group(body, [s * 0.132, 0.44, 0]),
      l = new Clay();
    l.ball([0, -0.132, 0.0], [0.095, 0.164, 0.1], r.skin);
    l.ball([0, -0.313, 0.034], [0.118, 0.116, 0.158], r.boots);
    l.finish(leg);
    legs.push(leg);
    const arm = group(body, [s * 0.258, 0.972, 0]),
      a = new Clay();
    a.ball([s * 0.048, -0.1, 0.0], [0.105, 0.145, 0.115], r.shirt, [0, 0, s * 0.21]);
    a.ball([s * 0.075, -0.234, 0.023], [0.079, 0.111, 0.084], r.skin);
    a.finish(arm);
    arms.push(arm);
  }
  const grip = group(arms[0], [-0.18, -0.6, 0.15]);
  grip.rotation.y = -Math.PI / 2;
  root.userData = { body, legs, arms, grip };
  return root;
}

const makers = {
  cottage,
  orchardTree,
  flowers,
  tabby,
  can,
  villager,
  townHall,
  marketStall,
  parkBench,
  pineTree,
  waypost,
};
const recipes = new Map();
export async function createModel(asset) {
  if (!asset) throw Error('Missing asset record');
  if (!asset.recipe && !recipes.has(asset.source)) {
    const res = await fetch('/' + asset.source.replace(/^\/+/, ''));
    if (!res.ok) throw Error('Missing resource ' + asset.source);
    recipes.set(asset.source, await res.json());
  }
  const recipe = asset.recipe ?? recipes.get(asset.source);
  if (!makers[recipe.model]) throw Error('Unknown model recipe ' + recipe.model);
  return makers[recipe.model](recipe);
}
export function animateActor(model, mode, t, wetProgress = 0) {
  const { body, legs, arms } = model?.userData || {};
  if (!body) return;
  const cycle = mode === 'walking' ? Math.sin(t * 9) : 0;
  body.position.y = Math.abs(cycle) * 0.039;
  legs.forEach((part, i) => (part.rotation.x = (i ? 1 : -1) * cycle * 0.39));
  arms.forEach((part, i) => (part.rotation.x = (i ? -1 : 1) * cycle * 0.25));
  body.rotation.x = mode === 'watering' ? 0.11 : 0;
  if (arms[0] && mode === 'watering') {
    arms[0].rotation.x = -0.43;
    arms[0].rotation.z = -0.45;
    model.userData.grip.rotation.z = -Math.sin((Math.min(1, wetProgress * 4) * Math.PI) / 2) * 0.7;
  } else if (arms[0]) {
    arms[0].rotation.z = 0;
    if (model.userData.grip) model.userData.grip.rotation.z = 0;
  }
}
