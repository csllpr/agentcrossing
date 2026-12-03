import { Clay, group } from './geometry.js';

// The same traveller wears a waxed jacket, ferry cap and canvas pack at camp,
// in the village, and after moving into a cottage.
export function rowanModel() {
  const root = group(),
    body = group(root),
    b = new Clay();
  const jacket = '#487b73',
    lapel = '#76a298',
    cloth = '#345367',
    skin = '#c99570',
    hair = '#604737';
  b.cylinder([0, 0.77, 0], 0.255, 0.33, 0.57, jacket, 18);
  b.box([0, 0.79, 0.24], [0.03, 0.48, 0.027], lapel, 0.09);
  for (const x of [-0.18, 0.18]) b.box([x, 0.68, 0.226], [0.14, 0.12, 0.037], lapel, 0.06, [0, x, 0]);
  b.box([0, 0.78, -0.25], [0.49, 0.48, 0.26], '#ad8050', 0.12);
  b.box([0, 0.94, -0.384], [0.45, 0.17, 0.045], '#c29865', 0.12);
  b.stick([-0.22, 1.045, 0.11], [0.21, 0.63, 0.22], 0.025, '#a4774a');
  b.ball([0, 1.1, 0], [0.24, 0.11, 0.22], '#d69563');
  b.ball([0, 1.42, 0], [0.355, 0.36, 0.306], skin);
  b.ball([0, 1.55, -0.064], [0.36, 0.237, 0.294], hair);
  for (const side of [-1, 1]) {
    b.ball([side * 0.34, 1.41, -0.02], [0.066, 0.085, 0.062], skin);
    b.ball([side * 0.134, 1.435, 0.28], [0.033, 0.044, 0.022], '#443c37');
    b.ball([side * 0.19, 1.35, 0.253], [0.047, 0.023, 0.02], '#d89a81');
    b.ball([side * 0.3, 1.55, -0.015], [0.07, 0.13, 0.12], hair);
  }
  b.ball([0, 1.366, 0.302], [0.049, 0.045, 0.045], skin);
  b.curve(
    [
      [-0.045, 1.293, 0.28],
      [0, 1.278, 0.29],
      [0.047, 1.29, 0.28],
    ],
    0.009,
    hair,
  );
  b.ball([0, 1.705, -0.016], [0.362, 0.128, 0.303], cloth, [0, 0, -0.08]);
  b.cylinder([0, 1.665, 0], 0.316, 0.333, 0.075, '#263f4b', 20);
  b.ball([0, 1.64, 0.22], [0.334, 0.046, 0.233], cloth, [0.07, 0, 0]);
  b.box([0, 1.694, 0.288], [0.082, 0.058, 0.021], '#e8bd73', 0.1);
  b.finish(body);
  const legs = [],
    arms = [];
  for (const side of [-1, 1]) {
    const leg = group(body, [side * 0.145, 0.49, 0]),
      boot = new Clay();
    boot.ball([0, -0.15, 0], [0.11, 0.19, 0.12], cloth);
    boot.box([0, -0.37, 0.053], [0.205, 0.19, 0.31], '#694b39', 0.18);
    boot.finish(leg);
    legs.push(leg);
    const arm = group(body, [side * 0.253, 0.96, 0]),
      sleeve = new Clay();
    sleeve.ball([side * 0.045, -0.133, 0], [0.102, 0.178, 0.107], jacket, [0, 0, side * 0.16]);
    sleeve.ball([side * 0.058, -0.265, 0.021], [0.081, 0.103, 0.08], skin);
    sleeve.finish(arm);
    arms.push(arm);
  }
  const grip = group(arms[0], [-0.18, -0.62, 0.21]);
  grip.rotation.y = -Math.PI / 2;
  root.userData = { body, legs, arms, grip };
  return root;
}
