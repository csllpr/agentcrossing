import * as T from 'three';
import { Clay, group } from './geometry.js';

// First-person exploration below the opaque surface uses a short underwater
// sightline. Gradated water surrounds the sand, stream grass and whelks.
export function riverbed() {
  const scene = new T.Scene();
  scene.fog = new T.FogExp2('#689c93', 0.18);
  scene.background = new T.Color('#669e98');
  const sky = new T.HemisphereLight('#d8efd2', '#849879', 2.2);
  const sunlight = new T.DirectionalLight('#e4f5cb', 1.5);
  sunlight.position.set(-3, 8, 3);
  scene.add(sky, sunlight);
  const root = group(scene),
    b = new Clay();
  const sphere = new T.SphereGeometry(5, 36, 24);
  const colors = new Float32Array(sphere.attributes.position.count * 3);
  const color = new T.Color();
  const deep = new T.Color('#316b70'),
    light = new T.Color('#a6dbb4');
  for (let i = 0; i < sphere.attributes.position.count; i++) {
    const y = sphere.attributes.position.getY(i) / 5;
    color
      .copy(deep)
      .lerp(light, Math.max(0, y * 0.7 + 0.23))
      .toArray(colors, 3 * i);
  }
  sphere.setAttribute('color', new T.BufferAttribute(colors, 3));
  const shell = new T.Mesh(sphere, new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true }));
  scene.add(shell);
  b.cylinder([0, -1.42, 0], 4.7, 4.75, 0.18, '#8ca28b', 32);
  for (let i = 0; i < 35; i++) {
    const a = i * 2.39996,
      r = 1.25 + (i % 7) * 0.43,
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    b.ball([x, -1.31, z], [0.15 + (i % 3) * 0.08, 0.11, 0.21], i % 2 ? '#a9b498' : '#708e83', [0, a, 0], 8);
    if (i % 3 === 0) {
      for (const side of [-1, 1])
        b.curve(
          [
            [x, -1.35, z],
            [x + side * 0.1, -1, z + 0.03],
            [x + side * 0.035, -0.65 + (i % 2) * 0.1, z],
          ],
          0.035,
          '#619c82',
        );
    }
    if (i % 5 === 0) {
      b.ball([x, -1.1, z], [0.24, 0.21, 0.14], '#dfb6a1');
      b.ring([x, -1.08, z + 0.1], 0.12, 0.032, '#f4d6b3', [0, 0, 0]);
    }
  }
  b.finish(root);
  const rises = group(root),
    air = new Clay();
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4,
      r = 0.7 + (i % 4) * 0.55;
    air.ring(
      [Math.cos(a) * r, (i % 7) * 0.34 - 1.07, Math.sin(a) * r],
      0.023 + (i % 3) * 0.018,
      0.006,
      '#b7e8d6',
      [0, -a + Math.PI / 2, 0],
    );
  }
  air.finish(rises);
  // Repeat a patch of sand on the stable river grid, so swimming changes
  // the view of nearby rocks rather than carrying the riverbed along.
  const beds = group(scene);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const bed = i === 0 && j === 0 ? root : root.clone();
      beds.add(bed);
      bed.position.set(i * 7, 0, j * 7);
    }
  let visible = false;
  return {
    get scene() {
      return visible ? scene : null;
    },
    update(actor, enabled, time) {
      visible = !!enabled;
      if (enabled) {
        shell.position.set(actor.x, actor.y + 1.394, actor.z);
        beds.position.set(7 * Math.round(actor.x / 7), actor.y + 1.394, 7 * Math.round(actor.z / 7));
        rises.position.y = Math.sin(time * 1.9) * 0.13;
        rises.rotation.y = time * 0.035;
      }
    },
    dispose() {
      const geometries = new Set();
      scene.traverse((m) => {
        if (m.geometry) geometries.add(m.geometry);
      });
      for (const g of geometries) g.dispose();
      shell.material.dispose();
      scene.clear();
    },
  };
}
