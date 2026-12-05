import { addClockHands, finishWindows } from './building-clock.js';
import * as T from 'three';
import { appearanceColor } from '../content/appearance.js';
import { Clay, group } from './geometry.js';

// A hipped roof with its ridge running east–west. The same construction
// makes the low hall roof and the much steeper cap over its clock.
export function hipRoof(clay, centre, width, depth, rise, ridge, colour) {
  const x = width / 2,
    z = depth / 2,
    r = ridge / 2;
  const roof = new T.BufferGeometry();
  roof.setAttribute(
    'position',
    new T.Float32BufferAttribute([-x, 0, -z, x, 0, -z, x, 0, z, -x, 0, z, -r, rise, 0, r, rise, 0], 3),
  );
  roof.setIndex([3, 2, 5, 3, 5, 4, 2, 1, 5, 1, 0, 4, 1, 4, 5, 0, 3, 4, 0, 1, 2, 0, 2, 3]);
  const panels = roof.toNonIndexed();
  panels.computeVertexNormals();
  clay.piece(panels, colour, centre);
  panels.dispose();
  roof.dispose();
}

function clock(clay, panes, root, centre, angle, trim, face, ink) {
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  const point = (x, y, front) => [
    centre[0] + x * cos + front * sin,
    centre[1] + y,
    centre[2] - x * sin + front * cos,
  ];
  // Set the cylinder axis to the local outward normal.
  const rotation = [Math.PI / 2, 0, -angle];
  clay.cylinder(point(0, 0, 0), 0.475, 0.475, 0.12, trim, 24, rotation);
  panes.cylinder(point(0, 0, 0.078), 0.39, 0.39, 0.055, face, 24, rotation);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      inner = i % 3 === 0 ? 0.26 : 0.3;
    clay.stick(
      point(inner * Math.sin(a), inner * Math.cos(a), 0.11),
      point(0.34 * Math.sin(a), 0.34 * Math.cos(a), 0.11),
      i % 3 === 0 ? 0.022 : 0.012,
      ink,
      undefined,
      5,
    );
  }
  addClockHands(root, centre, angle, ink);
  clay.ball(point(0, 0, 0.15), [0.04, 0.04, 0.04], trim, [], 8);
}

export function townHall(r) {
  const root = group(),
    b = new Clay(),
    panes = new Clay();
  const wallZ = -0.38,
    facade = 1.32;
  b.box([0, 0.19, wallZ], [6.9, 0.38, 3.6], r.stone, 0.04);
  b.box([0, 1.51, wallZ], [6.62, 2.42, 3.38], r.brick);
  b.box([0, 0.48, wallZ], [6.76, 0.11, 3.51], r.trim);
  // Thin mouldings, contrasting corner stones and window surrounds give the
  // civic façade its rhythm even when seen from the other side of the square.
  for (const x of [-3.23, 3.23])
    for (const z of [facade - 0.09, -2.0]) {
      for (let i = 0; i < 6; i++) b.box([x, 0.68 + i * 0.33, z], [i % 2 ? 0.2 : 0.3, 0.29, 0.21], r.stone);
    }
  for (const side of [-1, 1]) {
    const z = wallZ + side * 1.7;
    for (const x of [-2.42, -1.46, 1.46, 2.42]) {
      b.box([x, 1.52, z], [0.8, 1.16, 0.1], r.trim, 0.02);
      panes.box([x, 1.53, z + side * 0.065], [0.62, 0.98, 0.08], r.glass);
      b.box([x, 1.53, z + side * 0.12], [0.045, 1.01, 0.036], r.trim);
      b.box([x, 1.59, z + side * 0.12], [0.66, 0.045, 0.036], r.trim);
      b.box([x, 0.92, z + side * 0.08], [0.9, 0.1, 0.22], r.stone);
      b.box([x, 2.14, z + side * 0.06], [0.92, 0.12, 0.18], r.trim);
    }
  }
  for (const x of [-3.32, 3.32]) {
    const dir = Math.sign(x);
    for (const z of [-1.1, 0.28]) {
      b.box([x, 1.52, z], [0.1, 1.14, 1.01], r.trim);
      panes.box([x + dir * 0.07, 1.52, z], [0.06, 0.97, 0.84], r.glass);
      b.box([x + dir * 0.11, 1.52, z], [0.04, 1.0, 0.047], r.trim);
      b.box([x + dir * 0.11, 1.6, z], [0.04, 0.045, 0.87], r.trim);
    }
  }
  b.box([0, 2.71, wallZ], [6.91, 0.21, 3.64], r.trim, 0.035);
  hipRoof(b, [0, 2.79, wallZ], 7.18, 3.97, 1.32, 4.3, r.roof);
  for (let i = -3; i <= 3; i++)
    for (const side of [-1, 1]) {
      b.stick([i * 0.63, 2.82, wallZ + side * 1.94], [i * 0.63, 4.12, wallZ], 0.025, r.seam, 0.025, 6);
    }
  b.box([0, 4.12, wallZ], [4.42, 0.09, 0.12], r.seam, 0.02);

  b.box([0, 0.105, 2.06], [2.08, 0.21, 0.64], r.stone, 0.05);
  b.box([0, 0.24, 1.72], [1.9, 0.24, 0.64], r.trim, 0.03);
  b.box([0, 1.3, facade + 0.06], [1.41, 1.92, 0.17], r.trim, 0.03);
  b.box([0, 1.28, facade + 0.17], [1.17, 1.74, 0.11], r.door, 0.025);
  for (const x of [-0.31, 0.31]) {
    panes.box([x, 1.65, facade + 0.23], [0.43, 0.58, 0.04], r.glass);
    b.box([x, 0.86, facade + 0.23], [0.4, 0.52, 0.04], r.seam);
    b.ball([x * 0.26, 1.16, facade + 0.26], [0.042, 0.048, 0.04], r.brass, [], 8);
  }
  b.box([0, 1.28, facade + 0.224], [0.035, 1.73, 0.045], r.trim);
  for (const x of [-0.78, 0.78]) {
    b.box([x, 0.53, 1.98], [0.29, 0.36, 0.29], r.stone);
    b.cylinder([x, 1.43, 1.98], 0.099, 0.112, 1.51, r.trim, 12);
    b.box([x, 2.19, 1.98], [0.28, 0.13, 0.28], r.trim);
  }
  b.box([0, 2.36, 1.61], [2.1, 0.25, 1.23], r.trim, 0.045);
  hipRoof(b, [0, 2.48, 1.61], 2.26, 1.31, 0.52, 1.12, r.roof);

  b.box([0, 3.84, wallZ], [1.42, 0.6, 1.42], r.roof);
  b.box([0, 4.07, wallZ], [1.64, 0.18, 1.63], r.trim, 0.035);
  b.box([0, 4.65, wallZ], [1.32, 1.08, 1.32], r.door, 0.025);
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    clock(
      b,
      panes,
      root,
      [0.68 * Math.sin(a), 4.66, wallZ + 0.68 * Math.cos(a)],
      a,
      r.brass,
      r.trim,
      '#4c574d',
    );
  }
  b.box([0, 5.22, wallZ], [1.65, 0.14, 1.65], r.trim, 0.035);
  hipRoof(b, [0, 5.28, wallZ], 1.83, 1.81, 0.67, 0.1, r.roof);
  b.cylinder([0, 6.04, wallZ], 0.045, 0.086, 0.25, r.brass, 10);
  b.ball([0, 6.18, wallZ], [0.1, 0.11, 0.1], r.brass);
  b.finish(root);
  finishWindows(panes, root);
  return root;
}

export function marketStall(r, look = {}) {
  const root = group(),
    b = new Clay();
  const stripe = appearanceColor(look.dyeColor) || r.stripe;
  for (const x of [-1.32, 1.32])
    for (const z of [-0.78, 0.78]) {
      const postHeight = z > 0 ? 1.94 : 2.16;
      b.box([x, postHeight / 2, z], [0.13, postHeight, 0.13], r.wood, 0.03);
      b.box([x, 0.13, z], [0.21, 0.26, 0.21], r.edge, 0.03);
    }
  b.box([0, 0.93, 0.26], [2.78, 0.15, 1.31], r.edge, 0.025);
  b.box([0, 0.57, 0.65], [2.65, 0.62, 0.16], r.wood);
  for (let i = -4; i <= 4; i++) b.box([i * 0.28, 0.58, 0.75], [0.24, 0.48, 0.06], i % 2 ? r.wood : r.edge);
  b.box([0, 0.28, 0.76], [2.78, 0.1, 0.12], r.edge);
  b.box([0, 2.11, -0.69], [2.81, 0.12, 0.12], r.wood);
  b.box([0, 1.91, 0.83], [2.81, 0.12, 0.12], r.wood);
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.43,
      c = i % 2 ? r.canvas : stripe;
    b.box([x, 2.11, 0], [0.432, 0.086, 2.07], c, 0.023, [0.158, 0, 0]);
    b.box([x, 1.86, 1.0], [0.432, 0.23, 0.092], c, 0.035);
    b.ball([x, 1.75, 1.0], [0.216, 0.087, 0.048], c, [], 12);
  }
  for (let crate = 0; crate < 3; crate++) {
    const x = (crate - 1) * 0.83;
    b.box([x, 1.02, 0.34], [0.78, 0.11, 0.66], r.wood);
    for (const side of [-1, 1]) {
      b.box([x + side * 0.36, 1.13, 0.34], [0.067, 0.22, 0.67], r.edge);
      b.box([x, 1.11, 0.34 + side * 0.3], [0.71, 0.17, 0.06], r.edge);
    }
    for (let j = 0; j < 6; j++) {
      const px = x + ((j % 3) - 1) * 0.219,
        pz = 0.18 + Math.floor(j / 3) * 0.244;
      b.ball([px, 1.19, pz], [0.117, 0.106, 0.114], r.produce[crate], [], 10);
      if (j % 2 === 0) b.ball([px + 0.035, 1.28, pz], [0.059, 0.024, 0.034], '#71875c', [0, 0.35, 0.16], 8);
    }
  }
  b.finish(root);
  return root;
}

export function parkBench(r, look = {}) {
  const root = group(),
    b = new Clay();
  const dye = appearanceColor(look.dyeColor);
  const wood = dye || r.wood;
  const woodShade = dye ? new T.Color(dye).multiplyScalar(0.78) : r.woodShade;
  for (const x of [-0.665, 0.665]) {
    b.stick([x, 0.03, 0.31], [x, 0.48, 0.22], 0.054, r.iron, 0.052);
    b.stick([x, 0.03, -0.31], [x, 1.05, -0.35], 0.055, r.iron, 0.043);
    b.stick([x, 0.37, -0.28], [x, 0.38, 0.31], 0.053, r.iron);
    b.stick([x, 0.41, 0.25], [x, 0.62, 0.22], 0.038, r.iron);
    b.curve(
      [
        [x, 0.62, 0.24],
        [x, 0.665, 0.18],
        [x, 0.67, -0.16],
        [x, 0.64, -0.3],
      ],
      0.041,
      r.iron,
    );
  }
  for (let i = 0; i < 4; i++)
    b.box([0, 0.44, -0.19 + i * 0.132], [1.78, 0.105, 0.118], i % 2 ? wood : woodShade, 0.035);
  for (let i = 0; i < 3; i++) {
    const y = 0.63 + i * 0.172,
      z = -0.295 - i * 0.018;
    b.box([0, y, z], [1.8, 0.145, 0.075], i === 1 ? wood : woodShade, 0.055, [-0.11, 0, 0]);
    for (const x of [-0.665, 0.665]) b.ball([x, y, z + 0.045], [0.023, 0.024, 0.013], r.rivet, [], 8);
  }
  b.finish(root);
  return root;
}

// Ring vertices alternate between long branch tips and recessed notches.
function pineBough(clay, y, radius, height, tone, underside, phase) {
  const tips = 9,
    verts = [],
    indices = [];
  for (const [i, [rr, h]] of [
    [0.06, 1],
    [0.61, 0.56],
    [0.84, 0.25],
    [1, 0.08],
    [0.55, 0.115],
  ].entries()) {
    for (let k = 0; k < tips * 2; k++) {
      const a = phase + (k * Math.PI) / tips;
      const tip = k % 2 === 0;
      const r = radius * rr * (tip ? 1.0 : 0.86) * (1 + 0.045 * Math.sin(a * 3));
      const drape = i === 3 ? (tip ? -0.08 : 0.065) : 0;
      verts.push(Math.sin(a) * r, y + (h + drape) * height, Math.cos(a) * r);
      if (i === 0) continue;
      const ax = (i - 1) * tips * 2 + k,
        bx = (i - 1) * tips * 2 + ((k + 1) % (tips * 2));
      indices.push(ax, ax + tips * 2, bx, bx, ax + tips * 2, bx + tips * 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  clay.piece(g, tone, [0, 0, 0]);
  // Sprays lie between the two middle rings. Their folded tips follow
  // the sloping facets and read as clusters of needles from a distance.
  const sprigs = [];
  const at = (k, up) => {
    const column = (k + tips * 2) % (tips * 2);
    const pos = g.attributes.position;
    return new T.Vector3()
      .fromBufferAttribute(pos, tips * 4 + column)
      .lerp(new T.Vector3().fromBufferAttribute(pos, tips * 2 + column), up);
  };
  for (let k = 0; k < tips * 2; k += 2) {
    const level = 0.16 + 0.19 * Math.sin(k * 3.7 + phase);
    for (const side of [-1, 1]) {
      const high = at(k, level + 0.46).lerp(at(k + side, level + 0.46), 0.49);
      const middle = at(k, level + 0.13);
      const low = at(k, level);
      const tipsOnFace = side > 0 ? [low, high, middle] : [low, middle, high];
      for (const v of tipsOnFace) sprigs.push(v.x * 1.008, v.y + 0.006, v.z * 1.008);
    }
  }
  const strokes = new T.BufferGeometry();
  strokes.setAttribute('position', new T.Float32BufferAttribute(sprigs, 3));
  strokes.computeVertexNormals();
  clay.piece(strokes, new T.Color(tone).lerp(new T.Color('#a2bc90'), 0.24), [0, 0, 0]);
  strokes.dispose();
  g.dispose();
  clay.cylinder([0, y + 0.1 * height, 0], radius * 0.56, radius * 0.56, 0.06, underside, 18);
}

export function pineTree(r) {
  const root = group(),
    b = new Clay();
  b.cylinder([0, 0.83, 0], 0.23, 0.39, 1.66, r.trunk, 12);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + 0.21;
    b.stick(
      [0.41 * Math.sin(a), 0.05, 0.41 * Math.cos(a)],
      [0.16 * Math.sin(a), 0.54, 0.16 * Math.cos(a)],
      0.1,
      r.trunk,
      0.13,
    );
  }
  const tiers = [
    [0.83, 1.49, 1.85],
    [1.6, 1.28, 1.83],
    [2.35, 1.01, 1.64],
    [3.06, 0.73, 1.54],
  ];
  for (const [i, [y, rad, h]] of tiers.entries()) {
    pineBough(b, y, rad, h, r.needles[i], r.needles[0], i * 0.29);
  }
  b.cylinder([0, 4.5, 0], 0.012, 0.11, 0.33, r.tips, 10);
  b.finish(root);
  return root;
}

export function waypost(r, look = {}) {
  const root = group(),
    b = new Clay();
  const dye = appearanceColor(look.dyeColor);
  const boards = dye ? [dye, new T.Color(dye).lerp(new T.Color('white'), 0.22)] : r.boards;
  b.cylinder([0, 0.75, 0], 0.096, 0.13, 1.5, r.wood, 9);
  b.cylinder([0, 0.16, 0], 0.145, 0.16, 0.32, '#9d9b87', 9);
  b.ball([0, 1.55, 0], [0.112, 0.11, 0.112], r.wood, [], 9);
  for (const [i, dir] of [1, -1].entries()) {
    const y = 1.32 - i * 0.35;
    const outline = new T.Shape();
    outline.moveTo(-0.3, -0.13);
    outline.lineTo(0.31, -0.13);
    outline.lineTo(0.51, 0);
    outline.lineTo(0.31, 0.13);
    outline.lineTo(-0.3, 0.13);
    outline.closePath();
    const board = new T.ExtrudeGeometry(outline, { depth: 0.083, bevelEnabled: false });
    b.piece(
      board,
      boards[i],
      [dir * 0.09, y, dir > 0 ? 0.1 : 0.17],
      [1, 1, 1],
      [0, dir > 0 ? 0 : Math.PI, 0],
    );
    board.dispose();
    b.stick([-0.14, y, 0.203], [0.14, y, 0.203], 0.015, r.lettering, 0.015, 6);
  }
  b.finish(root);
  return root;
}
