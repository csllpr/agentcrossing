import { Color } from 'three';
import { appearanceColor } from '../content/appearance.js';
import { Clay, group } from './geometry.js';

function tabbyFeatures(b, r) {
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
    r.stripes,
  );
}

function villagerFace(b, r) {
  b.ball([0, 1.357, 0.01], [0.374, 0.384, 0.322], r.skin);
  for (const s of [-1, 1]) {
    b.ball([s * 0.356, 1.36, -0.002], [0.081, 0.104, 0.075], r.skin);
    b.ball([s * 0.133, 1.394, 0.306], [0.038, 0.048, 0.021], '#544943');
    b.ball([s * 0.205, 1.3, 0.274], [0.058, 0.025, 0.018], r.blush, [0, s * 0.35, 0]);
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
}

function croppedHair(b, color) {
  b.ball([0, 1.54, -0.057], [0.387, 0.244, 0.33], color);
  for (let i = 0; i < 8; i++) {
    const a = 0.73 + i * 0.7;
    b.ball(
      [0.312 * Math.sin(a), 1.444 + (Math.cos(a) > 0.2 ? 0.08 : 0), 0.247 * Math.cos(a)],
      [0.103, 0.16, 0.103],
      color,
      [0.07, 0, 0.34],
    );
  }
}

function hair(b, style, color, cat) {
  if (style === 'crop') {
    if (!cat) croppedHair(b, color);
    return;
  }
  const width = cat ? 0.49 : 0.38;
  const crown = cat ? 1.75 : 1.55;
  const depth = cat ? 0.4 : 0.32;
  b.ball([0, crown, -0.052], [width, 0.23, depth], color);
  if (style === 'bob') {
    b.ball([0, crown - 0.17, -depth * 0.58], [width * 0.99, 0.27, depth * 0.63], color);
    for (const side of [-1, 1]) {
      b.ball([side * width * 0.85, crown - 0.16, 0.046], [width * 0.24, 0.23, 0.172], color, [0.02, 0, side * 0.12]);
    }
    b.ball([-width * 0.2, crown + 0.01, depth * 0.75], [width * 0.69, 0.097, 0.094], color, [0, -0.09, -0.21]);
  } else {
    // Three swept locks form a visible crest above the forehead and profile.
    for (const [i, tilt] of [-0.42, -0.67, -0.9].entries()) {
      b.ball(
        [(i - 1) * width * 0.29, crown + 0.15 - i * 0.018, depth * (0.42 + i * 0.07)],
        [width * 0.22, 0.18 - i * 0.018, 0.12], color, [0.27, 0, tilt],
      );
    }
  }
}

function headwear(b, style, color, cat) {
  if (style === 'none') return;
  const y = cat ? 1.87 : 1.67;
  const scale = cat && style === 'brim' ? 1.15 : 1;
  if (style === 'brim') {
    b.ball([0, y, -0.03], [0.435 * scale, 0.072, 0.39 * scale], color, [0, 0, -0.055]);
    b.ball([0, y + 0.076, -0.044], [0.331 * scale, 0.161, 0.29 * scale], color, [0, 0, -0.055]);
    b.cylinder([0, y + 0.031, -0.041], 0.315 * scale, 0.323 * scale, 0.053, '#a8784c', 24, [0.03, 0, -0.055]);
  } else {
    const knit = new Color(color).multiplyScalar(0.78);
    const radius = cat ? 0.32 : 0.4;
    b.ball([0, y + 0.05, -0.032], [radius, 0.217, radius * 0.94], color, [0.09, 0, 0]);
    b.cylinder([0, y - 0.014, -0.032], radius * 1.01, radius, 0.079, knit, 24, [0.09, 0, 0]);
    b.ball([0, y + 0.259, -0.088], [0.088, 0.084, 0.088], color);
  }
}

function top(b, style, color, trim, r, cat) {
  const width = cat ? 0.37 : 0.31;
  const front = cat ? 0.306 : 0.237;
  if (style === 'apron') {
    // The shirt fits inside the tapered waist all the way around the apron.
    b.ball([0, 0.77, 0], [width * 0.875, cat ? 0.46 : 0.385, front], r.cream ?? '#f2e7d2');
    b.cylinder([0, 0.71, 0], width * 0.85, width, 0.48, color, 32);
    b.box([0, 0.76, width * 0.915], [0.24, 0.15, 0.045], trim, 0.13, [-0.16, 0, 0]);
    for (const side of [-1, 1]) {
      const x = side * width * 0.445;
      b.box([x, 1, front * 0.8], [0.08, 0.27, 0.07], color, 0.13, [0.23, 0, 0]);
      b.ball([x, 0.91, width * 0.81], [0.036, 0.036, 0.021], '#f2c776');
    }
    if (cat) {
      b.ball([0, 1.13, 0], [0.33, 0.12, 0.3], r.scarf);
      b.ball([0.19, 1.09, 0.25], [0.086, 0.14, 0.04], r.scarf, [0, 0, 0.6]);
    }
  } else if (style === 'cardigan') {
    // The contrasting yoke wraps around the shoulders so it also reads from behind.
    b.cylinder([0, 0.76, 0], width * 0.83, width * 1.03, 0.57, color, 18);
    b.cylinder([0, 0.992, 0], width * 0.842, width * 0.885, 0.113, trim, 18);
    b.box([0, 0.77, width * 0.94], [0.051, 0.46, 0.034], trim, 0.08, [-0.11, 0, 0]);
    for (let i = 0; i < 3; i++)
      b.ball([0, 0.91 - i * 0.125, width * 0.94 + i * 0.012], [0.027, 0.027, 0.021], '#f4d093');
    for (const x of [-1, 1])
      b.box([x * width * 0.54, 0.634, width * 0.84], [0.12, 0.09, 0.034], trim, 0.12, [0, x * 0.42, x * 0.11]);
  } else {
    b.ball([0, 0.78, 0], [width, 0.385, front], color);
    b.box([-width * 0.42, 0.8, front * 0.92], [0.131, 0.12, 0.025], trim, 0.09);
    for (let i = 0; i < 3; i++) b.ball([0, 0.99 - i * 0.099, front], [0.022, 0.021, 0.012], '#dfd8bc');
  }
}

function limbs(leg, arm, side, r, look, cat) {
  if (cat) {
    leg.ball([0, -0.165, 0.026], [0.118, 0.215, 0.137], r.fur);
    leg.ball([0, -0.351, 0.055], [0.133, 0.129, 0.166], r.cream);
    if (look.topStyle === 'apron') {
      arm.ball([side * 0.035, -0.14, 0.05], [0.108, 0.202, 0.109], r.fur, [0.24, 0, side * 0.19]);
    } else {
      arm.ball([side * 0.05, -0.20, 0.065], [0.091, 0.12, 0.098], r.fur, [0.24, 0, side * 0.19]);
    }
    arm.ball([side * 0.056, -0.267, 0.097], [0.093, 0.1, 0.091], r.cream);
    if (look.topStyle !== 'apron') {
      const length = look.topStyle === 'cardigan' ? 0.19 : 0.13;
      arm.ball([side * 0.03, -0.104, 0.038], [0.119, length, 0.121], look.topColor, [0.24, 0, side * 0.19]);
    }
  } else {
    leg.ball([0, -0.132, 0], [0.095, 0.164, 0.1], r.skin);
    leg.ball([0, -0.324, 0.034], [0.118, 0.116, 0.158], r.boots);
    const sleeve = look.topStyle === 'apron' ? '#f2e7d2' : look.topColor;
    const length = look.topStyle === 'cardigan' ? 0.19 : 0.145;
    arm.ball([side * 0.048, -0.1, 0], [0.105, length, 0.115], sleeve, [0, 0, side * 0.21]);
    arm.ball([side * 0.075, -0.234, 0.023], [0.079, 0.111, 0.084], r.skin);
  }
}

function actorModel(recipe, options, cat) {
  const root = group();
  const body = group(root);
  const legs = [], arms = [];
  for (const side of [-1, 1]) {
    legs.push(group(body, cat ? [side * 0.155, 0.48, 0] : [side * 0.132, 0.44, 0]));
    arms.push(group(body, cat ? [side * 0.327, 0.94, 0.02] : [side * 0.258, 0.972, 0]));
  }
  const grip = group(arms[0], cat ? [-0.18, -0.62, 0.21] : [-0.18, -0.6, 0.15]);
  grip.rotation.y = -Math.PI / 2;

  let previous;
  let torsoMesh;
  const legMeshes = [], armMeshes = [];
  function setAppearance(choices = {}) {
    const look = {
      hairStyle: choices.hairStyle ?? 'crop',
      headwear: choices.headwear ?? (cat ? 'none' : 'brim'),
      topStyle: choices.topStyle ?? (cat ? 'apron' : 'shirt'),
      bodyColor: appearanceColor(choices.bodyColor) ?? recipe.fur ?? recipe.skin,
      hairColor: appearanceColor(choices.hairColor) ?? recipe.stripes ?? recipe.hair,
      topColor: appearanceColor(choices.topColor) ?? recipe.apron ?? recipe.shirt,
      hatColor: appearanceColor(choices.hatColor) ?? recipe.hat ?? recipe.scarf,
    };
    if (previous && Object.keys(look).every((key) => previous[key] === look[key])) return;
    previous = look;
    const b = new Clay();
    const r = cat
      ? { ...recipe, fur: look.bodyColor, stripes: look.hairColor }
      : {
        ...recipe, skin: look.bodyColor,
        blush: look.bodyColor === recipe.skin ? '#da9d88' : new Color(look.bodyColor).lerp(new Color('#ac6a5f'), 0.32),
      };
    const trim = appearanceColor(choices.topColor)
      ? new Color(look.topColor).lerp(new Color('#f4e8ca'), 0.29)
      : recipe.pocket ?? '#89a4b2';
    top(b, look.topStyle, look.topColor, trim, r, cat);
    if (cat) tabbyFeatures(b, r);
    else {
      villagerFace(b, r);
      for (const side of [-1, 1]) b.ball([side * 0.13, 0.49, 0], [0.134, 0.173, 0.171], r.pants);
    }
    hair(b, look.hairStyle, look.hairColor, cat);
    headwear(b, look.headwear, look.hatColor, cat);
    torsoMesh = b.finish(body, torsoMesh);
    for (const [index, side] of [-1, 1].entries()) {
      const leg = new Clay(), arm = new Clay();
      limbs(leg, arm, side, r, look, cat);
      legMeshes[index] = leg.finish(legs[index], legMeshes[index]);
      armMeshes[index] = arm.finish(arms[index], armMeshes[index]);
    }
  }
  root.userData = { body, legs, arms, grip, setAppearance };
  setAppearance(options);
  return root;
}

export const tabby = (recipe, options) => actorModel(recipe, options, true);
export const villager = (recipe, options) => actorModel(recipe, options, false);
