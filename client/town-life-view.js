import * as T from 'three';
import { createCottageBounce } from './cottage-bounce.js';
import { dressPlank } from './bridge-planks.js';
import { rowanModel } from './rowan.js';
import { Clay, disposeTree, group, random } from './geometry.js';
import { surfaceAt } from '../content/terrain.js';

const wood = '#a26946',
  trim = '#f3dfb2',
  dark = '#624635',
  green = '#397d70',
  navy = '#315867',
  orange = '#d99859';

function legs(b, w, d, h) {
  for (const x of [-w, w]) for (const z of [-d, d]) b.box([x, h / 2, z], [0.075, h, 0.075], wood, 0.06);
}
function board(b, x, y, z, w, h, color) {
  b.box([x, y, z], [w, h, 0.09], wood, 0.06);
  b.box([x, y, z + 0.055], [w - 0.09, h - 0.085, 0.025], color, 0.04);
}
function furnitureModel(b, f) {
  switch (f.kind) {
    case 'chair':
    case 'blue-chair':
      legs(b, 0.28, 0.27, 0.5);
      b.box([0, 0.52, 0], [0.77, 0.16, 0.73], f.kind === 'blue-chair' ? '#4d719d' : '#bd885e', 0.09);
      for (const x of [-0.31, -0.1, 0.1, 0.31]) b.stick([x, 0.52, -0.24], [x, 1.12, -0.33], 0.034, wood);
      b.box([0, 1.11, -0.32], [0.79, 0.15, 0.13], wood, 0.08);
      break;
    case 'table':
      legs(b, 0.57, 0.3, 0.77);
      b.box([0, 0.8, 0], [1.45, 0.14, 0.86], wood, 0.06);
      for (const x of [-0.37, 0, 0.37]) b.box([x, 0.874, 0], [0.012, 0.009, 0.8], dark);
      break;
    case 'lamp':
      b.cylinder([0, 0.09, 0], 0.24, 0.27, 0.15, dark);
      b.stick([0, 0.16, 0], [0, 1.01, 0], 0.048, '#aa824c');
      b.cylinder([0, 1.04, 0], 0.17, 0.4, 0.47, f.lit ? '#ffe6a0' : '#b69a75', 16);
      b.ring([0, 0.814, 0], 0.39, 0.018, trim);
      b.ball([0, 1.31, 0], [0.045, 0.055, 0.045], wood);
      break;
    case 'cot':
      legs(b, 0.41, 0.83, 0.35);
      b.box([0, 0.36, 0], [1.13, 0.18, 2.05], wood, 0.05);
      b.box([0, 0.52, 0], [1.04, 0.22, 1.98], trim, 0.12);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++)
          b.box(
            [(i - 1.5) * 0.26, 0.645, 0.08 + j * 0.34],
            [0.255, 0.045, 0.33],
            ['#729d96', '#e9c688', '#cc8468'][(i + j) % 3],
            0.035,
          );
      b.box([0, 0.69, -0.62], [0.84, 0.19, 0.49], '#f3ddb3', 0.17);
      break;
    case 'wardrobe':
      b.box([0, 0.94, 0], [1.35, 1.88, 0.78], wood, 0.06);
      for (const x of [-0.31, 0.31]) {
        b.box([x, 1.01, 0.405], [0.58, 1.51, 0.09], green, 0.05);
        b.box([x, 1.25, 0.46], [0.41, 0.72, 0.025], '#77a89a', 0.05);
        b.ball([x * 0.38, 0.85, 0.485], [0.045, 0.045, 0.04], trim);
      }
      b.box([0, 1.94, 0], [1.47, 0.14, 0.88], trim, 0.08);
      break;
    case 'chest':
      b.box([0, 0.33, 0], [1.13, 0.64, 0.75], wood, 0.08);
      b.box([0, 0.68, 0], [1.18, 0.16, 0.81], green, 0.08);
      for (const x of [-0.38, 0.38]) b.box([x, 0.37, 0.385], [0.075, 0.59, 0.025], trim);
      b.box([0, 0.51, 0.403], [0.12, 0.17, 0.045], '#e3b456', 0.09);
      break;
    case 'fence':
      for (const x of [-0.45, -0.15, 0.15, 0.45]) {
        b.box([x, 0.42, 0], [0.16, 0.8, 0.12], trim, 0.06);
        b.cylinder([x, 0.86, 0], 0.001, 0.113, 0.12, trim, 4, [0, Math.PI / 4, 0]);
      }
      b.box([0, 0.51, -0.07], [1.1, 0.12, 0.1], wood);
      break;
  }
}
function destinationModel(b, f, state) {
  switch (f.kind) {
    case 'ferry':
    case 'return':
      b.cylinder([0, 0.08, 0], 0.46, 0.48, 0.15, dark, 12);
      b.stick([0, 0.15, 0], [0, 1.98, 0], 0.065, wood);
      for (const y of [0.76, 1.48]) b.ring([0, y, 0], 0.089, 0.021, trim);
      board(b, 0, 1.44, 0, 0.84, 0.51, navy);
      b.stick([-0.07, 1.34, 0.076], [-0.07, 1.61, 0.076], 0.013, trim);
      b.cylinder([0.032, 1.455, 0.08], 0.001, 0.145, 0.245, trim, 3, [0, 0, 0]);
      b.box([0, 1.305, 0.08], [0.39, 0.07, 0.03], orange, 0.1);
      break;
    case 'council':
      legs(b, 0.53, 0.25, 0.83);
      b.box([0, 0.81, 0], [1.35, 0.13, 0.78], wood, 0.04);
      b.box([0, 0.53, 0.26], [1.22, 0.48, 0.13], green, 0.06);
      b.box([-0.28, 0.9, 0.03], [0.42, 0.055, 0.35], trim, 0.03, [0, 0.1, 0]);
      for (const x of [-0.56, 0.56]) b.stick([x, 0.7, -0.27], [x, 1.7, -0.27], 0.034, wood);
      board(b, 0, 1.54, -0.27, 1.21, 0.46, green);
      for (let i = 0; i < 3; i++)
        b.box(
          [-0.33 + i * 0.32, 1.52, -0.204],
          [0.23, 0.28, 0.012],
          ['#f0daa1', '#e2b394', '#d8dfb1'][i],
          0.03,
          [0, 0, i * 0.06],
        );
      b.cylinder([0.34, 0.99, 0], 0.095, 0.085, 0.23, '#96a8a2');
      break;
    case 'cliff':
    case 'bank':
      b.box([-0.12, 0.31, 0], [0.11, 0.64, 0.11], wood, 0.08);
      board(b, 0, 0.59, 0, 0.42, 0.3, f.kind === 'bank' ? '#497e86' : green);
      b.box([0, 0.59, 0.079], [0.21, 0.035, 0.02], trim, 0.05, [0, 0, f.kind === 'cliff' ? 0.55 : 0]);
      if (f.kind === 'bank' && ['funding', 'ready'].includes(state.works.stage)) {
        for (let i = 0; i < (state.works.stage === 'ready' ? 5 : 3); i++)
          b.stick(
            [0.12, 0.065 + (i % 2) * 0.115, i * 0.08],
            [0.86, 0.065 + (i % 2) * 0.115, i * 0.08],
            0.073,
            wood,
          );
      }
      break;
    case 'lodge':
      b.box([0, 1.21, 0], [4.25, 2.42, 3.55], '#e9c393', 0.045);
      for (const side of [-1, 1])
        b.box([side * 1.09, 2.69, 0], [2.58, 0.21, 4.08], '#537d7b', 0.05, [0, 0, side * -0.49]);
      b.box([-0.22, 0.89, 1.79], [0.98, 1.78, 0.13], green, 0.07);
      b.box([-0.22, 0.08, 2.05], [1.42, 0.16, 0.62], wood, 0.07);
      for (const x of [-1.4, 1.31]) {
        b.box([x, 1.38, 1.81], [0.86, 0.88, 0.14], trim, 0.07);
        b.box([x, 1.38, 1.89], [0.68, 0.69, 0.025], '#759b9f');
        b.box([x, 1.38, 1.91], [0.044, 0.69, 0.02], trim);
        b.box([x, 1.38, 1.91], [0.68, 0.044, 0.02], trim);
      }
      break;
    case 'shells':
      for (let i = 0; i < 5; i++) {
        const x = Math.sin(i * 5) * 0.39,
          z = Math.cos(i * 4) * 0.19;
        b.ball([x, 0.14, z], [0.21, 0.13, 0.19], i % 2 ? '#bcc7b8' : '#cba68c', [0, i, 0.25], 8);
        for (const k of [-1, 0, 1])
          b.stick([x, 0.18, z + 0.14], [x + k * 0.115, 0.25, z - 0.08], 0.013, trim);
      }
      break;
    case 'camp':
    case 'tent':
      for (const side of [-1, 1])
        b.box([side * 0.45, 0.6, 0], [1.46, 0.08, 1.62], side === 1 ? '#bb7759' : '#e0ac80', 0.04, [
          0,
          0,
          -side * 0.94,
        ]);
      b.stick([0, 0, 0.81], [0, 1.2, 0.81], 0.032, wood);
      b.box([0, 0.042, 0], [1.7, 0.08, 1.57], dark);
      break;
    case 'exit':
      b.box([0, 0.026, 0], [1.31, 0.05, 0.45], green, 0.04);
      for (const x of [-0.49, -0.27, -0.05, 0.17, 0.39]) b.box([x, 0.054, 0], [0.06, 0.008, 0.41], trim);
      break;
    case 'tile': {
      const cliff = f.terrainKind === 'height',
        pond = f.terrainKind === 'river';
      const h = cliff ? 0.85 : 0.036;
      b.box([0, h / 2, 0], [f.width, h, f.depth], cliff ? '#9e8464' : pond ? '#69b5bb' : '#c0b7a5', 0.025);
      if (cliff) b.box([0, h + 0.022, 0], [f.width, 0.045, f.depth], '#9eb66b', 0.03);
      if (!cliff && !pond)
        for (const x of [-0.25, 0.25])
          b.box([x, 0.041, 0.02], [0.42, 0.01, 0.82], '#d1cabb', 0.1, [0, 0.05, 0]);
      break;
    }
  }
}
function roomShell(b, room) {
  const width = room?.expanded ? 12 : 8;
  const accent = room?.finish === 'Sea glass' ? '#71aaa1' : '#d9ab69';
  b.box([0, -0.25, 0], [width + 0.3, 0.48, 8.3], dark, 0.02);
  for (let i = 0; i < 16; i++)
    b.box([0, -0.04, -3.75 + i * 0.5], [width, 0.08, 0.489], i % 2 ? '#c8a27a' : '#d2ae83');
  b.box([0, 1.48, -4], [width + 0.15, 3, 0.17], '#eddbb7');
  b.box([-width / 2, 1.48, 0], [0.16, 3, 8], '#dcc7a3');
  b.box([width / 2, 0.37, 0], [0.17, 0.75, 8], '#d5b995');
  for (let y of [0.1, 0.91, 2.93]) {
    b.box([0, y, -3.88], [width, 0.095, 0.1], wood);
    b.box([-width / 2 + 0.09, y, 0], [0.1, 0.095, 8], wood);
  }
  for (let x = -width / 2 + 0.4; x < width / 2; x += 0.8) {
    b.box([x, 0.49, -3.889], [0.745, 0.68, 0.08], '#c69869', 0.04);
    b.box([x, 2.08, -3.9], [0.09, 0.15, 0.045], accent, 0.05, [0, 0, 0.77]);
  }
  for (const x of [-0.72, 0.72]) {
    b.box([x, 1.97, -3.83], [1.38, 1.37, 0.13], trim, 0.035);
    b.box([x, 1.98, -3.755], [1.23, 1.21, 0.02], '#95c9cd');
    b.aperture?.('window');
    b.box([x, 1.98, -3.737], [0.045, 1.21, 0.022], trim);
    b.box([x, 1.98, -3.737], [1.23, 0.045, 0.022], trim);
  }
  b.box([0, 1.25, -3.71], [3, 0.09, 0.3], wood, 0.045);
  b.box([0, 0.013, -0.1], [3.4, 0.027, 2.75], accent, 0.04);
  b.box([0, 0.032, -0.1], [3.02, 0.015, 2.37], room?.finish === 'Sea glass' ? '#b4cec0' : '#edd0a0', 0.04);
  for (let i = -2; i <= 2; i++)
    b.box([i * 0.49, 0.045, -0.11], [0.31, 0.008, 0.31], accent, 0.04, [0, Math.PI / 4, 0]);
}
function roomEnclosure(shell, width) {
  shell.box([width / 2, 1.85, 0], [0.16, 2.25, 8], '#e1c9a7');
  shell.box([0, 1.5, 4], [width, 3, 0.16], '#e3cdab');
  shell.box([0, 3.08, 0], [width, 0.15, 8], trim);
  shell.box([0, 1.12, 3.865], [1.43, 2.24, 0.16], wood, 0.035);
  shell.box([0, 1.09, 3.764], [1.15, 2.08, 0.07], green, 0.04);
  shell.aperture?.('door');
  shell.ball([0.39, 1.01, 3.698], [0.062, 0.062, 0.07], '#cdac6d');
}

function probeShell(builder, room) {
  roomShell(builder, room);
  roomEnclosure(builder, room.expanded ? 12 : 8);
}

function cayShell(b) {
  b.box([0, -0.48, 0], [240, 0.18, 240], '#61aeb5');
  const rng = random(149);
  // Three concentric rings form shallow surf, wet sand, and an irregular,
  // level beach. The walkable rectangle lies entirely on the upper ring.
  const count = 52;
  const rim = Array.from({ length: count }, (_, i) => {
    const t = (i / count) * Math.PI * 2,
      c = Math.cos(t),
      s = Math.sin(t),
      step = 0.99 + 0.022 * Math.sin(t * 5) + 0.016 * Math.cos(t * 7);
    return [Math.sign(c) * Math.abs(c) ** 0.63 * 6.6 * step, Math.sign(s) * Math.abs(s) ** 0.63 * 5.3 * step];
  });
  const vertices = [],
    colors = [];
  function triangle(a, c, d, tint) {
    vertices.push(...a, ...c, ...d);
    const color = new T.Color(tint);
    for (let i = 0; i < 3; i++) colors.push(color.r, color.g, color.b);
  }
  for (let i = 0; i < count; i++) {
    const p = rim[i],
      q = rim[(i + 1) % count];
    const at = (v, r, y) => [v[0] * r, y, v[1] * r];
    triangle([0, 0, 0], at(q, 1, 0), at(p, 1, 0), '#e8cf9e');
    for (const [a, c, y, z, tint] of [
      [1, 1.09, 0, -0.19, '#dbbd91'],
      [1.09, 1.13, -0.19, -0.265, '#c6b398'],
      [1.13, 1.15, -0.265, -0.272, '#d4e5d4'],
      [1.15, 1.28, -0.272, -0.35, '#88bcb1'],
    ]) {
      triangle(at(p, a, y), at(q, a, y), at(p, c, z), tint);
      triangle(at(p, c, z), at(q, a, y), at(q, c, z), tint);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  b.shapes.push(geo);
  for (let i = 0; i < 95; i++) {
    const x = (rng() - 0.5) * 10,
      z = (rng() - 0.5) * 7.8;
    if (Math.abs(x) < 2.2 && Math.abs(z) < 1.4) continue;
    b.ball(
      [x, 0.006, z],
      [0.025 + rng() * 0.065, 0.012, 0.026 + rng() * 0.026],
      i % 4 ? '#d4b88a' : '#f3dfbd',
      [0, rng() * 4, 0],
      6,
    );
  }
  // Boarding quay and mooring bollards remain legible from both lenses.
  for (let i = 0; i < 11; i++)
    b.box([0, 0.045, 2.55 + i * 0.24], [1.8, 0.09, 0.225], i % 2 ? '#ad8667' : '#bc9673', 0.03);
  for (const x of [-0.98, 0.98])
    for (const z of [3, 4.9]) {
      b.cylinder([x, 0.18, z], 0.105, 0.125, 0.65, wood, 10);
      b.ring([x, 0.39, z], 0.11, 0.024, trim);
    }
  for (const [x, z] of [
    [-4.5, -1.8],
    [3.9, -1.4],
    [4.6, 3.4],
    [-3.7, 3.85],
  ]) {
    for (let j = 0; j < 5; j++) {
      const size = 0.19 + rng() * 0.37;
      b.ball(
        [x + (rng() - 0.5) * 0.8, size * 0.18, z + (rng() - 0.5) * 0.6],
        [size, size * 0.52, size * 0.74],
        j % 2 ? '#9c9e92' : '#86958e',
        [0.19, rng() * 4, 0.2],
        8,
      );
    }
  }
  for (const [x, z] of [
    [-3.7, -2.6],
    [4.3, 1.8],
    [3.9, -3.1],
  ]) {
    b.stick([x, 0, z], [x + 0.12, 1.78, z], 0.12, wood, 0.082);
    for (let i = 0; i < 7; i++) {
      const r = (i * 6.28) / 7;
      b.ball(
        [x + 0.1 + Math.sin(r) * 0.49, 1.8, z + Math.cos(r) * 0.49],
        [0.23, 0.077, 0.67],
        i % 2 ? '#6c9972' : '#508874',
        [0.28, r, 0],
      );
    }
  }
}
function bridgeModel(b, f) {
  const horizontal = f.width >= f.depth,
    len = Math.max(f.width, f.depth),
    span = Math.min(f.width, f.depth);
  const at = (s, y, v) => (horizontal ? [s, y, v] : [v, y, s]);
  const size = (l, h, w) => (horizontal ? [l, h, w] : [w, h, l]);
  const n = Math.ceil(len / 0.26);
  const pitch = len / n, rng = random(2703);
  for (let i = 0; i < n; i++) {
    const along = -len / 2 + (i + 0.5) * pitch;
    b.box(at(along, 0.044, 0), size(pitch - 0.015, 0.085, span), i % 2 ? '#c4a07b' : '#b78f69', 0.035);
    dressPlank(b, at, along, 0.0865, pitch, span, horizontal, rng);
  }
  for (const side of [-1, 1]) {
    for (const d of [-len / 2, 0, len / 2])
      b.box(at(d, 0.37, (side * span) / 2), size(0.11, 0.75, 0.11), wood, 0.05);
    b.stick(at(-len / 2, 0.62, (side * span) / 2), at(len / 2, 0.62, (side * span) / 2), 0.033, trim);
  }
}

// Draw from the same fixtures that supply ranges, collision and ownership.
// Outdoor meshes keep their previous visibility through each interior visit.
export function createTownLifeView(scene, world, { player, residents, clearMeadow, horizon }) {
  const root = group(scene);
  if (!world.town) return { update() {} };
  const bounce = createCottageBounce(scene);
  let version = -1,
    roomKey,
    hidden = [];
  const outdoorRoots = scene.children.filter(
    (o) =>
      o !== root &&
      !o.userData.managesLocations &&
      o !== player &&
      !o.isLight &&
      o.renderOrder !== 10000 &&
      !residents.some((v) => v.model === o || v.drops === o) &&
      (o.isGroup || (o.isMesh && !o.isInstancedMesh)),
  );
  const scarves = new WeakMap();
  const pins = new WeakSet();
  const fullDispose = () => {
    for (const child of root.children.slice()) {
      disposeTree(child);
      root.remove(child);
    }
  };
  let enclosedWalls;
  function refresh(location) {
    enclosedWalls = null;
    horizon.untrack(root);
    fullDispose();
    const s = world.town.state;
    const b = new Clay();
    if (location.startsWith('room:')) {
      const room = s.homes[location.slice(5)],
        width = room?.expanded ? 12 : 8;
      roomShell(b, room);
      const shell = new Clay();
      roomEnclosure(shell, width);
      enclosedWalls = shell.finish(root);
      enclosedWalls.castShadow = false;
    }
    if (location === 'shell-cay') cayShell(b);
    b.finish(root);
    const fixtures = world.town.targets(world.player);
    if (location === 'outdoors') {
      const bridges = s.changes.filter((f) => f.kind === 'bridge');
      clearMeadow([...fixtures, ...world.living.state.sites, ...bridges]);
      for (const f of bridges) {
        const structure = new Clay(),
          g = group(root, [f.x, world.map.terrain.baseHeight, f.z]);
        bridgeModel(structure, f);
        structure.finish(g);
      }
    }
    for (const f of fixtures) {
      if (f.existing) continue;
      // The editable pond and cliff overlay their original ground patch.
      const y =
        location !== 'outdoors'
          ? 0
          : f.kind === 'tile'
            ? world.map.terrain.baseHeight + 0.006
            : surfaceAt(world.map, f.x, f.z).height;
      const g = group(root, [f.x, y, f.z]),
        clay = new Clay();
      g.rotation.y = (f.rotation * Math.PI) / 180;
      furnitureModel(clay, f);
      destinationModel(clay, f, s);
      if (f.kind === 'camp' || f.kind === 'guest') {
        const visitor = rowanModel();
        if (f.kind === 'camp') visitor.position.set(0.96, 0, 0.5);
        g.add(visitor);
      }
      clay.finish(g);
      if (f.kind === 'lamp' && f.lit) {
        const glow = new T.PointLight('#ffd794', 3.2, 4, 2);
        glow.position.y = 1;
        g.add(glow);
      }
    }
    if (location === 'outdoors') horizon.track(root, false);
  }
  function pose(a, model) {
    const p = world.town.appearance(a);
    if (world.town.state.roles[a.id] === 'builder' && !pins.has(model)) {
      const badge = new Clay(),
        panel = group(model.userData.body, [0.142, 0.915, 0.247]);
      badge.box([0, 0, 0], [0.135, 0.135, 0.028], '#e4b968', 0.1, [0, 0, 0.77]);
      badge.stick([-0.026, -0.026, 0.025], [0.035, 0.033, 0.025], 0.009, '#7e5639');
      badge.box([0.014, 0.036, 0.026], [0.067, 0.026, 0.019], '#7e5639', 0.04, [0, 0, -0.69]);
      badge.finish(panel);
      pins.add(model);
    }
    if (p.outfit === 'Ferry scarf' && !scarves.has(model)) {
      const scarf = group(model.userData.body),
        b = new Clay();
      b.ring([0, 1.1, 0.005], 0.242, 0.051, orange, [Math.PI / 2, 0, 0]);
      b.box([0.115, 0.99, 0.2], [0.11, 0.32, 0.085], orange, 0.08, [0, 0, 0.18]);
      b.finish(scarf);
      scarves.set(model, scarf);
    }
    const scarf = scarves.get(model);
    if (scarf) scarf.visible = p.outfit === 'Ferry scarf';
    if (p.seat) {
      const f = world.town.targets(a).find((f) => f.id === p.seat.id);
      if (!f) return;
      const y = a.location === 'outdoors' ? surfaceAt(world.map, f.x, f.z).height : 0;
      model.position.set(f.x, y + (f.kind === 'cot' ? 0.79 : 0.44), f.z);
      const { body, legs } = model.userData;
      if (f.kind === 'cot') {
        body.rotation.x = -Math.PI / 2;
        model.position.z += 0.58;
      } else {
        body.position.y = -0.37;
        legs.forEach((l) => (l.rotation.x = -1.3));
      }
    }
    if (p.traversal) {
      const t = (world.time - p.traversal.started) / 0.55;
      if (t >= 0 && t < 1 && p.traversal.from) {
        const from = p.traversal.from;
        model.position.set(
          from.x + (a.x - from.x) * t,
          from.y + (a.y - from.y) * t + Math.sin(t * Math.PI) * 0.46,
          from.z + (a.z - from.z) * t,
        );
        model.userData.arms[0].rotation.x = -0.72;
      }
    }
  }
  function update(cottageBounce = false) {
    const location = world.player.location || 'outdoors';
    if (location !== roomKey) {
      for (const [o, on] of hidden) o.visible = on;
      hidden = [];
      if (location !== 'outdoors')
        for (const o of outdoorRoots) {
          hidden.push([o, o.visible]);
          o.visible = false;
        }
    }
    if (version !== world.town.revision || location !== roomKey) {
      version = world.town.revision;
      roomKey = location;
      refresh(location);
    }
    if (enclosedWalls) enclosedWalls.visible = !player.visible;
    const room = cottageBounce && location.startsWith('room:') ? world.town.state.homes[location.slice(5)] : null;
    bounce.update(room, probeShell);
    pose(world.player, player);
    for (const view of residents) {
      view.model.visible = view.state.location === location;
      if (!view.model.visible) view.drops.visible = false;
      else pose(view.state, view.model);
    }
  }
  return { update, dispose: bounce.dispose };
}
