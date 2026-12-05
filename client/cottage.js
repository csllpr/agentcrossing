import * as T from 'three';
import { appearanceColor } from '../content/appearance.js';
import { COTTAGE_STEP } from '../content/plaza-paths.js';
import { finishWindows } from './building-clock.js';
import { Clay, group } from './geometry.js';
import { hipRoof } from './town-models.js';

function gabledRoof(b, panes, r, timber) {
  const outline = new T.Shape();
  outline.moveTo(-2.23, 2.39);
  outline.lineTo(0, 3.92);
  outline.lineTo(2.23, 2.39);
  outline.closePath();
  const gable = new T.ExtrudeGeometry(outline, { depth: 3.43, bevelEnabled: false });
  b.piece(gable, r.plaster, [0, 0, -1.72]);
  gable.dispose();
  for (const side of [-1, 1]) {
    const angle = -side * 0.598;
    b.box([side * 1.19, 3.17, 0], [2.99, 0.18, 4.08], r.wood, 0.025, [0, 0, angle]);
    if (timber) {
      for (let board = 0; board < 12; board++)
        b.box([side * 1.235, 3.27, (board - 5.5) * 0.346], [3.04, 0.14, 0.35],
          r.roof[board % 4], 0.048, [0, 0, angle]);
    } else {
      // Shingle courses give the original cottage its scalloped fired tiles.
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
    }
    b.stick([0, 4.02, 2.075], [side * 2.53, 2.3, 2.075], 0.09, r.trim, 0.09);
    b.box([side * 2.13, 1.3, 1.74], [0.14, 2.06, 0.12], r.wood, 0.045);
  }
  b.cylinder([0, 4.12, 0], 0.145, 0.145, 4.22, r.roof[1], 12, [Math.PI / 2, 0, 0]);
  b.cylinder([0, 3.1, 1.76], 0.45, 0.45, 0.16, r.wood, 24, [Math.PI / 2, 0, 0]);
  panes.cylinder([0, 3.1, 1.86], 0.33, 0.33, 0.07, r.glass, 24, [Math.PI / 2, 0, 0]);
  b.box([0, 3.1, 1.91], [0.64, 0.065, 0.04], r.trim);
  b.box([0, 3.1, 1.91], [0.065, 0.64, 0.04], r.trim);
}

function entrance(b, panes, r) {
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
}

function facadeWindows(b, panes, r, decoration) {
  for (const x of [-1.51, 1.3]) {
    b.box([x, 1.45, 1.795], [0.94, 0.96, 0.14], r.wood, 0.045);
    panes.box([x, 1.45, 1.88], [0.76, 0.77, 0.08], r.glass, 0.035);
    b.box([x, 1.45, 1.935], [0.78, 0.056, 0.04], r.trim);
    b.box([x, 1.45, 1.938], [0.056, 0.79, 0.04], r.trim);
    if (decoration === 'shutters') {
      for (const side of [-1, 1]) {
        const centre = x + side * 0.565;
        b.box([centre, 1.45, 1.792], [0.23, 0.94, 0.09], r.door, 0.045);
        for (let slat = -2; slat <= 2; slat++)
          b.box([centre, 1.45 + slat * 0.15, 1.851], [0.19, 0.082, 0.035], r.trim, 0.04, [0.19, 0, 0]);
      }
    }
    if (decoration !== 'flowers') continue;
    b.box([x, 0.95, 1.94], [1.08, 0.2, 0.33], r.wood, 0.055);
    for (let j = 0; j < 7; j++) {
      let xx = x + (j - 3) * 0.123;
      b.ball([xx, 1.08 + (j % 2) * 0.045, 2.0], [0.13, 0.12, 0.11], '#799e65');
      if (j % 2 === 0) b.ball([xx, 1.17, 2.045], [0.083, 0.07, 0.07], j % 4 ? '#eea487' : '#f4ce7e');
    }
  }
}

function coastalRoof(b, r) {
  // Broad weatherboards wrap around all four walls below a low hipped roof.
  for (let course = 0; course < 8; course++) {
    const y = 0.44 + course * 0.258;
    for (const side of [-1, 1]) {
      b.box([side * 2.225, y, 0], [0.04, 0.225, 3.45], r.plaster, 0.025, [0, 0, side * 0.065]);
      b.box([0, y, side * 1.73], [4.44, 0.225, 0.04], r.plaster, 0.025, [-side * 0.065, 0, 0]);
    }
  }
  b.box([0, 2.44, 0], [4.98, 0.18, 4.08], r.trim, 0.035);
  hipRoof(b, [0, 2.52, 0], 5.03, 4.12, 1.33, 2.18, r.roof[0]);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1])
      b.stick([end * 1.09, 3.85, 0], [end * 2.515, 2.52, side * 2.06], 0.048, r.roof[2]);
    for (const x of [-0.76, -0.38, 0, 0.38, 0.76])
      b.stick([x, 3.85, 0], [x, 2.52, side * 2.06], 0.025, r.roof[1]);
  }
  b.stick([-1.09, 3.85, 0], [1.09, 3.85, 0], 0.062, r.roof[2]);
}

function timberFrame(b, r) {
  // Carved braces follow the roof pitch and carry around the sides.
  for (const side of [-1, 1]) {
    b.box([0, 2.38, side * 1.755], [4.45, 0.16, 0.15], r.wood, 0.025);
    for (const x of [-1, 1]) {
      b.stick([x * 1.78, 2.43, side * 1.76], [x * 0.58, 3.35, side * 1.76], 0.087, r.wood, 0.087, 4);
      b.box([x * 0.92, 2.81, side * 1.754], [0.105, 0.81, 0.12], r.wood);
    }
    b.box([side * 2.22, 2.38, 0], [0.12, 0.16, 3.5], r.wood);
    b.box([side * 2.22, 0.5, 0], [0.12, 0.14, 3.5], r.wood);
    for (const z of [-1.6, 0, 1.6])
      b.box([side * 2.22, 1.44, z], [0.13, 1.9, 0.15], r.wood, 0.025);
    for (const z of [-1.6, 1.6])
      b.stick([side * 2.22, 0.53, z], [side * 2.22, 2.33, 0], 0.083, r.wood, 0.083, 4);
  }
}

export function cottage(recipe, look = {}) {
  const root = group(),
    b = new Clay(),
    panes = new Clay();
  const r = { ...recipe };
  const roofColor = appearanceColor(look.roofColor);
  r.plaster = appearanceColor(look.wallColor) || r.plaster;
  if (roofColor) {
    const base = new T.Color(roofColor);
    r.roof = [base, base.clone().lerp(new T.Color('white'), 0.09),
      base.clone().multiplyScalar(0.81), base.clone().lerp(new T.Color('white'), 0.15)];
  }
  b.box([0, 0.18, 0], [4.65, 0.36, 3.62], '#ab9981', 0.065);
  b.box([0, 1.36, 0], [4.44, 2.16, 3.45], r.plaster, 0.025);
  if (look.style === 'coastal') coastalRoof(b, r);
  else {
    gabledRoof(b, panes, r, look.style === 'timber');
    if (look.style === 'timber') timberFrame(b, r);
  }
  b.box([1.33, 3.82, -0.64], [0.53, 1.36, 0.57], '#bb7961', 0.045);
  for (const y of [3.34, 3.62, 3.9, 4.19]) b.box([1.33, y, -0.64], [0.54, 0.035, 0.58], '#dca889', 0.03);
  b.box([1.33, 4.51, -0.64], [0.71, 0.19, 0.74], r.trim, 0.07);
  b.box([1.33, 4.611, -0.64], [0.42, 0.014, 0.43], '#705649', 0.055);
  entrance(b, panes, r);
  facadeWindows(b, panes, r, look.decoration ?? 'flowers');
  b.box([0.58, 1.85, 1.94], [0.17, 0.26, 0.19], '#755e4d', 0.08);
  panes.box([0.58, 1.85, 2.05], [0.12, 0.16, 0.05], '#ffdf9c', 0.06);
  b.finish(root);
  finishWindows(panes, root);
  return root;
}
