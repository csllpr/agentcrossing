// Low-poly painted wood, clay and woven objects from the field club's catalog.
import * as T from 'three';
import { WATER_REFLECTION_LAYER } from './planar-water.js';
import { waterAppearance } from '../content/living.js';
import { riverbed } from './riverbed.js';
import { Clay, disposeTree, group } from './geometry.js';
import { surfaceAt } from '../content/terrain.js';
const oak = '#ab7451',
  bark = '#775441',
  cream = '#f5dfad',
  sea = '#518d87',
  iron = '#68777c',
  brass = '#e7b963';

function top(b, y = 0.7) {
  for (const x of [-0.5, 0.5])
    for (const z of [-0.26, 0.26]) b.box([x, y / 2, z], [0.12, y, 0.12], oak, 0.04);
  b.box([0, y, 0], [1.3, 0.12, 0.86], bark, 0.035);
  for (let i = -1; i <= 1; i++) b.box([0, y + 0.074, i * 0.27], [1.28, 0.06, 0.26], oak, 0.035);
}
function book(b, x, y, z) {
  b.box([x, y, z], [0.42, 0.075, 0.32], sea, 0.05, [0, -0.22, 0]);
  b.box([x, y + 0.052, z], [0.37, 0.04, 0.28], cream, 0.035, [0, -0.22, 0]);
  b.box([x, y + 0.08, z], [0.021, 0.018, 0.27], oak, 0.02, [0, -0.22, 0]);
}
function flower(b, x, y, z, c) {
  b.stick([x, 0.06, z], [x, y, z], 0.018, '#528b5e');
  for (let i = 0; i < 5; i++)
    b.ball([x + 0.08 * Math.sin(i * 1.257), y, z + 0.08 * Math.cos(i * 1.257)], [0.075, 0.04, 0.075], c);
  b.ball([x, y + 0.025, z], [0.055, 0.035, 0.056], brass);
}
function specimen(b, id, x, y, z, scale = 1) {
  const p = (dx, dy, dz) => [x + dx * scale, y + dy * scale, z + dz * scale];
  const size = (a, b, c) => [a * scale, b * scale, c * scale];
  if (id === 'fish') {
    b.ball(p(0, 0, 0), size(0.22, 0.105, 0.085), '#779793');
    b.ball(p(-0.21, 0, 0), size(0.095, 0.11, 0.03), brass, [0, 0, -0.45]);
    b.ball(p(0.13, 0.024, 0.068), size(0.021, 0.021, 0.017), bark);
  } else if (id === 'bug') {
    b.ball(p(0, 0, 0), size(0.04, 0.06, 0.12), bark);
    for (const side of [-1, 1])
      b.ball(p(side * 0.105, 0.055, 0), size(0.13, 0.025, 0.13), '#a5d7a1', [0, 0, side * 0.42]);
  } else if (id === 'creature' || id === 'fossil') {
    b.ball(p(0, 0, 0), size(0.17, 0.15, 0.1), id === 'fossil' ? '#c4a481' : '#efbbae');
    b.ring(p(0, 0.012, 0.075), 0.1 * scale, 0.025 * scale, cream, [0, 0, 0]);
  } else if (id === 'art') {
    b.box(p(0, 0, 0), size(0.37, 0.28, 0.05), brass, 0.025);
    b.box(p(0, 0, 0.035), size(0.3, 0.21, 0.018), '#81aba2');
    b.ball(p(0.06, 0.035, 0.052), size(0.045, 0.045, 0.01), cream);
  } else if (id === 'apple') {
    b.ball(p(0, 0, 0), size(0.16, 0.16, 0.15), '#cc6755');
    b.stick(p(0, 0.12, 0), p(0.025, 0.22, 0.02), 0.016 * scale, bark);
    b.ball(p(0.073, 0.175, 0), size(0.067, 0.018, 0.031), '#87aa5a');
  } else if (id === 'wood') {
    for (const dy of [0, 0.09]) b.stick(p(-0.2, dy, -0.06), p(0.21, dy + 0.04, 0.09), 0.08 * scale, oak);
  } else if (id === 'ore' || id === 'unassessed')
    b.ball(p(0, 0, 0), size(0.2, 0.15, 0.17), iron, [0.2, 0.5, 0], 7);
  else if (id === 'crop') {
    b.ball(p(0, 0, 0), size(0.13, 0.13, 0.12), '#e6c273');
    b.ball(p(0.05, 0.13, 0), size(0.095, 0.04, 0.05), '#89a55e', [0, 0, 0.55]);
  } else {
    b.box(p(0, 0, 0), size(0.36, 0.25, 0.29), id === 'lost-pouch' ? '#d79766' : cream, 0.16);
    b.box(p(0, 0.038, 0.002), size(0.07, 0.23, 0.294), sea, 0.04);
  }
}
function drawStation(t, s) {
  const root = group(),
    b = new Clay();
  switch (t.kind) {
    case 'orchard': {
      if (s.trunk === 'empty') {
        b.ball([0, 0.03, 0], [0.43, 0.045, 0.37], '#a18562');
        break;
      }
      b.cylinder([0, s.trunk === 'tree' ? 0.56 : 0.17, 0], 0.14, 0.21, s.trunk === 'tree' ? 1.12 : 0.34, oak);
      if (s.trunk === 'stump') {
        b.cylinder([0, 0.35, 0], 0.134, 0.14, 0.016, cream);
        break;
      }
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05,
          bx = 0.41 * Math.cos(a),
          bz = 0.4 * Math.sin(a),
          by = 1.23 + (i % 2) * 0.26;
        b.stick([0, 0.65, 0], [bx, by, bz], 0.075, oak, 0.04);
        b.ball(
          [bx, by + 0.22, bz],
          [0.54, 0.48, 0.49],
          ['#729661', '#86a265', '#93ad69'][i % 3],
          [0.2, a, 0.2],
          9,
        );
        if (i < s.fruit) specimen(b, 'apple', bx * 1.7, by + 0.025, bz * 1.7, 0.94);
      }
      b.ball([0, 1.85, 0], [0.53, 0.42, 0.48], '#9cb96b', [], 9);
      break;
    }
    case 'quarry':
      b.ball([0, 0.3, 0], [0.62, 0.53, 0.47], '#87958d', [0.1, 0, 0.2], 8);
      b.ball([-0.35, 0.19, 0.13], [0.35, 0.26, 0.28], '#a3aca0', [0.1, 0.3, 0.2], 8);
      for (let i = 0; i < s.ore; i++)
        b.box([-0.22 + i * 0.16, 0.55, 0.21], [0.08, 0.07, 0.18], '#cfb578', 0.035, [0.6, -0.5, 0.3]);
      break;
    case 'patch': {
      const p = s.plot;
      b.box([0, 0.049, 0], [1.56, 0.1, 1.04], p.wet ? '#725741' : '#a88055', 0.06);
      for (const x of [-0.8, 0.8]) b.box([x, 0.09, 0], [0.075, 0.16, 1.16], oak, 0.06);
      for (const z of [-0.55, 0.55]) b.box([0, 0.09, z], [1.66, 0.16, 0.075], oak, 0.06);
      for (const x of [-0.48, 0, 0.48]) {
        if (p.seed) {
          b.ball([x, 0.115, -0.15], [0.16, 0.09, 0.12], '#91714f');
          if (p.stage) specimen(b, 'crop', x, 0.14, -0.15, 0.5 + p.stage * 0.3);
        }
        if (p.weed || p.seed)
          for (const sign of [-1, 1])
            b.ball([x + 0.045 * sign, 0.19, -0.13], [0.055, 0.16, 0.045], '#779d56', [0, 0, sign * 0.5]);
      }
      p.flowers.forEach((id, i) =>
        flower(
          b,
          -0.46 + i * 0.45,
          0.4,
          0.27,
          id === 'daisy' ? '#f8dd78' : id === 'rose' ? '#e49b90' : '#efbc77',
        ),
      );
      break;
    }
    case 'dig':
      b.ball([0, 0.01, 0], [0.49, 0.046, 0.37], s.pit.open ? '#66513c' : '#b39a70');
      if (s.pit.buried || s.pit.fossil)
        for (const sign of [-1, 1]) b.box([0, 0.066, 0], [0.05, 0.035, 0.37], cream, 0, [0, sign * 0.68, 0]);
      break;
    case 'workshop':
      top(b);
      book(b, -0.32, 0.86, 0.06);
      b.box([0.36, 0.91, -0.12], [0.25, 0.13, 0.2], iron, 0.045);
      b.stick([0.22, 0.88, 0.28], [0.38, 1.0, -0.12], 0.036, oak);
      b.box([-0.32, 1.04, -0.38], [0.55, 0.42, 0.06], bark, 0.04);
      for (let i = 0; i < 3; i++) b.box([-0.48 + i * 0.15, 1.08, -0.33], [0.045, 0.24, 0.045], brass, 0.03);
      break;
    case 'kitchen':
      b.box([0, 0.41, 0], [0.99, 0.79, 0.78], '#a57c64', 0.085);
      b.box([0, 0.41, 0.4], [0.6, 0.37, 0.04], bark, 0.08);
      b.ball([0, 0.34, 0.44], [0.18, 0.1, 0.03], '#f4ad60');
      b.box([0, 0.83, 0], [1.08, 0.09, 0.84], iron, 0.05);
      b.ball([-0.12, 1.0, 0.025], [0.3, 0.24, 0.26], sea);
      b.cylinder([-0.12, 1.14, 0.025], 0.25, 0.23, 0.06, cream);
      b.ball([-0.12, 1.195, 0.025], [0.055, 0.043, 0.055], bark);
      b.cylinder([0.35, 1.26, -0.26], 0.09, 0.12, 0.88, iron);
      break;
    case 'chest':
      b.box([0, 0.3, 0], [1.1, 0.52, 0.66], oak, 0.06);
      b.box([0, 0.59, 0], [1.13, 0.18, 0.69], sea, 0.11);
      for (const x of [-0.36, 0.36]) b.box([x, 0.35, 0], [0.075, 0.57, 0.69], cream, 0.035);
      b.box([0, 0.46, 0.355], [0.17, 0.18, 0.07], brass, 0.07);
      break;
    case 'shop':
      if (!t.placementId) {
        top(b);
        for (const x of [-0.56, 0.56]) b.cylinder([x, 1.21, -0.28], 0.038, 0.052, 0.91, oak);
        for (let i = 0; i < 5; i++)
          b.box([-0.61 + i * 0.3, 1.71, 0], [0.296, 0.08, 1.13], i % 2 ? cream : sea, 0.025, [0.12, 0, 0]);
        specimen(b, 'apple', -0.29, 0.97, 0.03);
        specimen(b, 'crop', 0.16, 0.93, 0.07);
        book(b, 0.38, 0.85, -0.2);
      }
      break;
    case 'stream':
      for (const x of [-0.21, 0.21]) b.stick([x, 0, 0], [x + 0.03, 0.59, 0], 0.06, oak);
      b.box([0, 0.5, 0], [0.62, 0.32, 0.075], sea, 0.06);
      specimen(b, 'fish', 0, 0.5, 0.077, 0.8);
      break;
    case 'meadow':
      for (let i = 0; i < 6; i++)
        flower(
          b,
          Math.cos(i) * 0.36,
          0.23 + (i % 3) * 0.08,
          Math.sin(i) * 0.25,
          i % 2 ? '#e39799' : '#f2d08b',
        );
      break;
    case 'balloon':
      if (s.balloon) {
        b.ball([0, 2.24, 0], [0.29, 0.36, 0.27], '#e69577');
        b.cylinder([0, 1.89, 0], 0.025, 0.044, 0.08, brass);
        b.stick([0, 1.87, 0], [0.04, 1.45, 0], 0.01, cream);
        specimen(b, 'present', 0.04, 1.33, 0, 0.83);
      } else b.ball([0, 0.03, 0], [0.12, 0.036, 0.087], '#e69577');
      break;
    case 'museum':
      top(b, 0.76);
      b.box([0, 1.01, -0.335], [1.2, 0.36, 0.068], sea, 0.04);
      for (const x of [-0.58, 0.58]) b.stick([x, 0.82, 0.32], [x, 1.3, 0.32], 0.038, brass);
      b.box([0, 1.35, 0], [1.32, 0.07, 0.84], cream, 0.04);
      Object.keys(s.museum).forEach((id, i) =>
        specimen(b, id, ((i % 3) - 1) * 0.33, 1.0, Math.floor(i / 3) * -0.24 + 0.13, 0.6),
      );
      if (!Object.keys(s.museum).length) book(b, 0, 0.91, 0.08);
      break;
    case 'mailbox':
      b.box([0, 0.54, 0], [0.13, 1.08, 0.15], oak, 0.065);
      b.box([0, 1.14, 0], [0.48, 0.42, 0.57], sea, 0.12);
      b.box([0, 1.12, 0.294], [0.38, 0.29, 0.042], cream, 0.07);
      b.box([0, 1.18, 0.324], [0.24, 0.036, 0.025], bark, 0.05);
      b.stick([0.26, 1.06, 0], [0.26, 1.48, 0], 0.024, iron);
      b.box([0.26, 1.46, 0.09], [0.037, 0.1, 0.19], '#dd8865', 0.04);
      break;
    case 'green':
      b.box([0, 0.035, 0], [1.24, 0.055, 0.9], '#cb896a', 0.08);
      for (const x of [-0.46, 0.46]) b.box([x, 0.065, 0], [0.07, 0.015, 0.86], cream, 0.04);
      book(b, -0.27, 0.108, 0.15);
      b.box([0.2, 0.25, -0.14], [0.46, 0.37, 0.22], sea, 0.085);
      b.ring([0.2, 0.43, -0.14], 0.11, 0.022, oak, [0, 0, 0]);
      b.cylinder([0.18, 0.24, -0.018], 0.105, 0.105, 0.032, cream, 12, [Math.PI / 2, 0, 0]);
      break;
  }
  b.finish(root);
  return root;
}

function heldTool(id) {
  const g = group(),
    b = new Clay();
  switch (id) {
    case 'axe':
    case 'shovel':
      b.stick([0, -0.2, 0], [0.1, 0.64, 0], 0.033, oak);
      if (id === 'axe') b.box([0.22, 0.57, 0], [0.29, 0.19, 0.084], iron, 0.085, [0, 0, 0.1]);
      else b.ball([0.12, 0.77, 0], [0.15, 0.22, 0.046], iron, [0, 0, -0.12]);
      break;
    case 'rod':
      b.stick([0, -0.15, 0], [0.36, 1.14, 0.045], 0.026, oak, 0.012);
      b.stick([0.36, 1.14, 0.045], [0.36, 0.55, 0.045], 0.005, cream);
      b.ball([0.36, 0.53, 0.045], [0.025, 0.045, 0.025], '#e19674');
      break;
    case 'net':
      b.stick([0, -0.15, 0], [0.12, 0.59, 0], 0.028, oak);
      b.ring([0.14, 0.79, 0], 0.2, 0.023, cream, [0, 0, -0.2]);
      for (const x of [-0.12, 0, 0.12])
        b.stick([0.14 + x, 0.64, 0], [0.14 + x * 0.5, 0.8, -0.2], 0.009, '#d3dcad');
      break;
    case 'sling':
      for (const side of [-1, 1]) b.stick([0, -0.12, 0], [side * 0.16, 0.31, 0], 0.035, oak);
      b.stick([-0.16, 0.31, 0], [0.16, 0.31, 0], 0.013, iron);
      break;
    case 'pole':
      b.stick([0, -0.55, 0], [0.18, 1.24, 0], 0.04, '#adac75');
      break;
    case 'ladder':
      for (const x of [-0.17, 0.17]) b.stick([x, -0.39, 0], [x, 0.73, 0], 0.033, oak);
      for (let i = 0; i < 4; i++)
        b.stick([-0.17, -0.27 + 0.27 * i, 0], [0.17, -0.27 + 0.27 * i, 0], 0.025, cream);
      break;
  }
  b.finish(g);
  return g;
}
const signatures = {
  orchard: (s) => s.trunk + s.fruit,
  quarry: (s) => s.ore,
  patch: (s) => JSON.stringify(s.plot),
  dig: (s) => JSON.stringify(s.pit),
  museum: (s) => Object.keys(s.museum).join(),
  balloon: (s) => s.balloon,
};
function clear(group) {
  group.traverse((mesh) => mesh.geometry?.dispose());
  group.removeFromParent();
}
export function createLivingView(world, looseTool) {
  const root = group(),
    fixtures = new Map(),
    actors = new Map(),
    loose = new Map();
  root.userData.managesLocations = true;
  const outdoor = group(root);
  const moth = group(outdoor),
    float = group(outdoor),
    fish = group(outdoor),
    bubbles = group(outdoor);
  let eyeCamera;
  const viewpoint = group(root),
    eyeGrip = group(viewpoint, [0.29, -0.29, -0.52]),
    tip = new T.Vector3();
  eyeGrip.scale.setScalar(0.54);
  eyeGrip.rotation.set(-0.7, -0.52, -0.34);
  let eyeItem,
    eyeModel,
    waterForms,
    clonedForm = false;
  const lineMaterial = new T.LineBasicMaterial({ color: '#e2dfc9', transparent: true, opacity: 0.74 });
  const sculpt = (target, draw) => {
    const b = new Clay();
    draw(b);
    b.finish(target);
  };
  sculpt(moth, (b) => specimen(b, 'bug', 0, 0, 0));
  sculpt(fish, (b) => specimen(b, 'fish', 0, 0, 0, 1.3));
  sculpt(float, (b) => {
    b.ball([0, 0, 0], [0.075, 0.1, 0.075], '#e8876a');
    b.cylinder([0, 0.1, 0], 0.029, 0.04, 0.1, cream);
  });
  sculpt(bubbles, (b) => {
    for (let i = 0; i < 4; i++)
      b.ring([Math.cos(i) * 0.14, 0.016 + i * 0.018, Math.sin(i) * 0.12], 0.06 + i * 0.012, 0.012, '#bee5dc');
  });
  const under = riverbed();
  function bindActor(actor, model) {
    const vest = group(model.userData.body);
    sculpt(vest, (b) => {
      const resident = actor !== world.player;
      const x = resident ? 0.4 : 0.32,
        z = resident ? 0.34 : 0.25;
      b.cylinder([0, 0.78, 0], x * 0.91, x, 0.44, '#46898a', 18);
      for (const side of [-1, 1]) {
        b.ball([side * x * 0.47, 0.96, z * 0.7], [0.065, 0.21, 0.054], '#f3c579', [0.2, 0, -side * 0.13]);
        b.ball([side * x * 0.52, 0.76, z * 0.98], [0.091, 0.091, 0.03], '#e6b469', [0, side * 0.2, 0]);
      }
      b.box([0, 0.83, z * 1.03], [0.055, 0.35, 0.031], cream, 0.03);
    });
    vest.visible = false;
    if (actor === world.player) waterForms = model.userData.waterTools;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3));
    const line = new T.Line(geometry, lineMaterial);
    line.frustumCulled = false;
    line.visible = false;
    outdoor.add(line);
    actors.set(actor.id, { actor, model, held: null, tool: null, vest, line, prize: null, find: null });
  }
  function update(firstPerson = false, horizon) {
    const l = world.living;
    if (!l) return;
    const s = l.state;
    outdoor.visible = world.player.location === 'outdoors';
    viewpoint.visible = !!(firstPerson && eyeCamera);
    if (viewpoint.visible) {
      viewpoint.position.copy(eyeCamera.position);
      viewpoint.quaternion.copy(eyeCamera.quaternion);
      const a = l.account(world.player),
        held = l.equipped(world.player)?.definitionId;
      const definition = s.items[held],
        waterForm = waterAppearance(definition);
      const found = a.gesture?.find;
      const id = found || held;
      if (eyeItem !== id) {
        if (eyeModel) {
          if (clonedForm) eyeModel.removeFromParent();
          else clear(eyeModel);
        }
        clonedForm = false;
        if (found) {
          eyeModel = group();
          sculpt(eyeModel, (b) => specimen(b, found, 0, 0.38, 0, 1.5));
        } else if (waterForm && waterForms?.has(waterForm)) {
          clonedForm = true;
          eyeModel = waterForms.get(waterForm).clone();
          eyeModel.traverse((part) => part.layers.disable(WATER_REFLECTION_LAYER));
          eyeModel.visible = true;
        } else eyeModel = heldTool(definition?.heldForm || id);
        eyeModel.scale.setScalar(clonedForm ? 0.73 : 1);
        if (clonedForm) eyeModel.rotation.y = Math.PI;
        eyeGrip.add(eyeModel);
        eyeItem = id;
      }
      eyeGrip.rotation.x = found ? -0.23 : -0.7;
      if (waterForm && world.player.mode === 'watering')
        eyeGrip.rotation.z = -0.34 - world.player.progress * 0.65;
      else eyeGrip.rotation.z = -0.34;
    }
    under.update(world.player, firstPerson && l.account(world.player).diving, world.time);
    for (const t of s.sites) {
      const key = signatures[t.kind]?.(s) ?? true;
      let entry = fixtures.get(t.id);
      if (!entry || key !== entry.key) {
        if (entry) {
          horizon?.untrack(entry.model);
          clear(entry.model);
        }
        const model = drawStation(t, s);
        entry = { key, model };
        fixtures.set(t.id, entry);
        outdoor.add(model);
      }
      entry.model.position.set(t.x, surfaceAt(world.map, t.x, t.z).height, t.z);
      if (t.kind === 'balloon') entry.model.position.y += s.balloon ? Math.sin(world.time * 1.5) * 0.06 : 0;
      if (horizon && !entry.tracked) {
        horizon.track(entry.model, t.kind === 'balloon');
        entry.tracked = true;
      }
      if (t.kind === 'meadow') {
        moth.visible = s.bugs > 0;
        moth.position.copy(entry.model.position);
        moth.position.x += Math.sin(world.time * 2) * 0.28;
        moth.position.y += 0.49 + Math.sin(world.time * 4) * 0.12;
        moth.rotation.y = world.time;
        moth.rotation.z = Math.sin(world.time * 10) * 0.32;
      }
      if (t.kind === 'stream') {
        const p = t.water || t,
          y = surfaceAt(world.map, p.x, p.z).height;
        const line = Object.values(s.actors).find((a) => a.cast)?.cast;
        float.visible = !!line;
        float.position.set(
          p.x,
          y + (line && world.time > line.bite ? 0.005 : 0.12) + Math.sin(world.time * 4) * 0.026,
          p.z,
        );
        fish.visible = s.fish > 0;
        fish.position.set(p.x + 0.19 * Math.sin(world.time), y + 0.018, p.z + 0.19 * Math.cos(world.time));
        fish.scale.y = 0.28;
        fish.rotation.y = world.time * 0.64;
        bubbles.visible = s.creatures > 0;
        bubbles.position.set(p.x + 0.1, y + 0.045, p.z + 0.26);
      }
    }
    for (const d of s.ground) {
      let mesh = loose.get(d.id);
      if (!mesh) {
        const form = waterAppearance(s.items[d.stack.definitionId]);
        mesh = looseTool?.(form, d.stack.appearance);
        if (mesh) root.add(mesh);
        else {
          mesh = group(root);
          sculpt(mesh, (b) => specimen(b, d.stack.definitionId, 0, 0.16, 0));
        }
        loose.set(d.id, mesh);
      }
      mesh.visible = d.location === world.player.location;
      mesh.position.set(d.x, d.location === 'outdoors' ? surfaceAt(world.map, d.x, d.z).height : 0, d.z);
    }
    for (const [id, mesh] of loose)
      if (!s.ground.some((d) => d.id === id)) {
        mesh.removeFromParent();
        disposeTree(mesh);
        loose.delete(id);
      }
    for (const view of actors.values()) {
      const { actor, model } = view,
        a = l.account(actor);
      if (!a) continue;
      const id = l.equipped(actor)?.definitionId,
        held = s.items[id]?.heldForm || id;
      view.vest.visible = held === 'swimwear';
      if (view.held !== held) {
        if (view.tool) clear(view.tool);
        view.tool = heldTool(held);
        model.userData.grip?.add(view.tool);
        view.held = held;
      }
      view.line.visible = !!a.cast && actor.location === 'outdoors';
      if (view.line.visible) {
        const rod = actor === world.player && viewpoint.visible ? eyeModel : view.tool;
        rod?.localToWorld(tip.set(0.36, 1.14, 0.045));
        const attr = view.line.geometry.attributes.position;
        attr.setXYZ(0, tip.x, tip.y, tip.z);
        attr.setXYZ(1, float.position.x, float.position.y, float.position.z);
        attr.needsUpdate = true;
      }
      const find = a.gesture?.find;
      if (view.find !== find) {
        if (view.prize) clear(view.prize);
        view.prize = null;
        if (find) {
          view.prize = group(model, a.gesture.type === 'eat' ? [0, 1.29, 0.38] : [-0.39, 1.72, 0.3]);
          sculpt(view.prize, (b) => specimen(b, find, 0, 0, 0, 1.7));
        }
        view.find = find;
      }
      const arms = model.userData.arms;
      if (!arms?.length) continue;
      if (a.emote) arms[0].rotation.z = -1.9 + Math.sin(world.time * 12) * 0.21;
      if (a.cast || a.swing) arms[0].rotation.x = -0.81;
      const pose = a.gesture?.type,
        phase = (a.gesture?.until - world.time) / 1.1;
      if (
        [
          'hook',
          'reel',
          'catch',
          'shoot',
          'chop',
          'strike',
          'excavate',
          'dig',
          'sow',
          'harvest',
          'craft',
          'cook',
          'eat',
        ].includes(pose)
      ) {
        arms[0].rotation.x = -0.28 - Math.sin(phase * Math.PI) * 1.24;
        if (['catch', 'reel', 'eat'].includes(pose)) arms[1].rotation.x = -0.71;
      }
      if (s.green?.members.includes(actor.id)) {
        const play = s.green.activity;
        arms[0].rotation.x = play === 'read' ? -0.85 : -0.64 + Math.sin(world.time * 5) * 0.28;
        arms[1].rotation.x = play === 'exercise' ? arms[0].rotation.x : -0.61;
      }
      if (a.swimming) {
        arms[0].rotation.x = Math.sin(world.time * 4) * 0.68;
        arms[1].rotation.x = -arms[0].rotation.x;
      }
    }
  }
  update();
  return {
    group: root,
    get underwaterScene() {
      return under.scene;
    },
    update,
    bindActor,
    bindFirstPerson(camera) {
      eyeCamera = camera;
    },
    dispose() {
      for (const v of actors.values()) if (v.tool) clear(v.tool);
      if (clonedForm) eyeModel?.removeFromParent();
      for (const v of actors.values()) {
        clear(v.vest);
        if (v.prize) clear(v.prize);
      }
      lineMaterial.dispose();
      under.dispose();
      clear(root);
    },
  };
}
