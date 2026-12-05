import { tabby, villager } from './actor-models.js';
import { cottage } from './cottage.js';
import * as T from 'three';
import { appearanceColor, appearanceModel, resolveAppearance } from '../content/appearance.js';
import { Clay, group, random } from './geometry.js';
import { townHall, marketStall, parkBench, pineTree, waypost } from './town-models.js';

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
  const trunkSectors = 40;
  const trunk = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    trunkSectors,
  );
  const positions = trunk.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const flare = 1 + 0.31 * Math.max(0, Math.cos(5 * Math.atan2(z, x))) * Math.exp(-4 * y);
    positions.setXYZ(i, x * flare - 0.12 * Math.sin(2 * y), y, z * flare + 0.03 * y);
  }
  // LatheGeometry splits its UV seam. Clay uses vertex colours, so join the
  // last strip to the first before deriving smooth normals for the flared trunk.
  const seam = trunkSectors * profile.length;
  for (let i = 0; i < trunk.index.count; i++) trunk.index.setX(i, trunk.index.getX(i) % seam);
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
      const sector = ((start + j) % 20) * (trunkSectors / 20);
      const i = sector * profile.length + row;
      const angle = (sector * 2 * Math.PI) / trunkSectors;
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
    b.ball([x, y, z], [rx, ry, rz], r.leaves[tone]);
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
    b.ball([x, y, z], [0.226, 0.213, 0.22], r.fruit);
    b.ball([x + 0.012, y + 0.2, z], [0.057, 0.023, 0.051], '#83934f', [], 8);
    b.ball([x + 0.105, y + 0.24, z + 0.01], [0.134, 0.032, 0.057], r.leaves[1], [0.12, 0, 0.38], 8);
  }
  b.finish(root);
  return root;
}

function can(r, look = {}) {
  const root = group(),
    b = new Clay();
  b.cylinder([0, 0.27, 0], 0.265, 0.22, 0.49, r.metal, 32);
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
  b.stick([0.13, 0.15, 0.02], [0.56, 0.51, 0.02], 0.085, r.metal, 0.051, 20);
  // Bake the enamel first so equipping a differently dyed instance can update
  // just those vertices. The first-person copy shares this geometry.
  const enamelVertices = b.shapes.reduce((n, shape) => n + shape.attributes.position.count, 0);
  b.ring([0, 0.515, 0], 0.255, 0.029, r.rim);
  b.cylinder([0, 0.501, 0], 0.236, 0.236, 0.013, r.inside, 32);
  b.ring([0, 0.06, 0], 0.215, 0.025, r.rim);
  b.stick([0.51, 0.47, 0.02], [0.61, 0.56, 0.02], 0.055, r.rim, 0.116, 24);
  const enamel = b.finish(root);
  enamel.material = new T.MeshPhongMaterial({ vertexColors: true, specular: '#747e78', shininess: 34 });
  let current = r.metal;
  root.userData.setAppearance = (next) => {
    const hex = appearanceColor(next.dyeColor) || r.metal;
    if (current === hex) return;
    current = hex;
    const color = new T.Color(hex);
    const attribute = enamel.geometry.attributes.color;
    for (let i = 0; i < enamelVertices; i++) attribute.setXYZ(i, color.r, color.g, color.b);
    attribute.needsUpdate = true;
  };
  root.userData.setAppearance(look);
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
export async function modelFactory(asset) {
  if (!asset) throw Error('Missing asset record');
  if (!asset.recipe && !recipes.has(asset.source)) {
    const source = asset.source;
    const pending = fetch('/' + source.replace(/^\/+/, '')).then((res) => {
      if (!res.ok) throw Error('Missing resource ' + source);
      return res.json();
    });
    recipes.set(source, pending.catch((error) => {
      recipes.delete(source);
      throw error;
    }));
  }
  const recipe = asset.recipe ?? await recipes.get(asset.source);
  if (!makers[recipe.model]) throw Error('Unknown model recipe ' + recipe.model);
  return (...layers) => makers[recipe.model](recipe, resolveAppearance(recipe.model, asset.appearance, ...layers));
}
export async function createModel(asset, ...layers) {
  const build = await modelFactory(asset);
  return build(...layers);
}

export async function actorView(asset, actor, authored) {
  let previous = actor.appearance;
  const model = await createModel(asset, authored, previous);
  function updateAppearance() {
    if (actor.appearance === previous) return;
    previous = actor.appearance;
    model.userData.setAppearance?.(resolveAppearance(appearanceModel(asset), asset.appearance, authored, previous));
  }
  return { model, updateAppearance };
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
