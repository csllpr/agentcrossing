import * as T from 'three';
import { compileSoftShadows } from './soft-shadows.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake rigid pieces to one draw call while leaving animated joints independent.
export const surface = new T.MeshLambertMaterial({ vertexColors: true });
surface.onBeforeCompile = compileSoftShadows;
const cache = new Map();
const v = (x, y, z) => new T.Vector3(x, y, z);
const base = (key, create) => {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key);
};
export class Clay {
  shapes = [];
  piece(geometry, color, pos, scale = [1, 1, 1], angles = [0, 0, 0], quaternion) {
    const geom = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geom.deleteAttribute('uv');
    const mat = new T.Matrix4().compose(
      v(...pos),
      quaternion || new T.Quaternion().setFromEuler(new T.Euler(...angles)),
      v(...scale),
    );
    geom.applyMatrix4(mat);
    const tint = new T.Color(color),
      colors = new Float32Array(geom.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geom.setAttribute('color', new T.BufferAttribute(colors, 3));
    this.shapes.push(geom);
  }
  box(p, dim, c, r = 0, rot = [0, 0, 0]) {
    // Radius is a fraction of each dimension for small bevels and eased edges.
    const g = base('box' + r, () => (r ? new RoundedBoxGeometry(1, 1, 1, 1, r) : new T.BoxGeometry(1, 1, 1)));
    this.piece(g, c, p, dim, rot);
  }
  ball(p, dim, c, rot = [0, 0, 0], segments) {
    // Chord error scales with radius / segments². A one-metre radius needs
    // 32 sides to keep the equatorial outline within 5 mm of the circle.
    // Multiples of four keep each authored axis extremum on the mesh.
    segments ??= T.MathUtils.clamp(4 * Math.ceil(8 * Math.sqrt(Math.max(...dim))), 12, 32);
    this.piece(
      base('sphere' + segments, () => new T.SphereGeometry(1, segments, Math.max(5, segments / 2))),
      c,
      p,
      dim,
      rot,
    );
  }
  cylinder(p, top, bottom, h, c, segments = 12, rot = [0, 0, 0]) {
    const ratio = top / bottom;
    this.piece(
      base('cyl' + ratio + 'x' + segments, () => new T.CylinderGeometry(ratio, 1, 1, segments)),
      c,
      p,
      [bottom, h, bottom],
      rot,
    );
  }
  stick(a, b, rad, clr, rad2 = rad, n = 8) {
    const av = v(...a),
      bv = v(...b),
      dir = bv.clone().sub(av),
      center = av.clone().lerp(bv, 0.5);
    this.piece(
      base('stick' + rad2 / rad + 'x' + n, () => new T.CylinderGeometry(rad2 / rad, 1, 1, n)),
      clr,
      center.toArray(),
      [rad, dir.length(), rad],
      [],
      new T.Quaternion().setFromUnitVectors(v(0, 1, 0), dir.normalize()),
    );
  }
  curve(points, r, c, tipColor) {
    const path = new T.CatmullRomCurve3(points.map((p) => v(...p)));
    const steps = Math.max(14, (points.length - 1) * 6), sides = r < 0.03 ? 6 : 12;
    const g = new T.TubeGeometry(path, steps, r, sides, false);
    this.piece(g, c, [0, 0, 0]);
    if (tipColor !== undefined) {
      // Align the hemisphere's equator to the tube's terminal ring. Their
      // vertices and normals meet exactly across the change in colour.
      const frame = new T.Matrix4().makeBasis(g.normals[steps], g.tangents[steps], g.binormals[steps].clone().negate());
      const cap = base('tubeCap' + sides, () => new T.SphereGeometry(1, sides, 4, 0, 2 * Math.PI, 0, Math.PI / 2));
      this.piece(cap, tipColor, points.at(-1), [r, r, r], [], new T.Quaternion().setFromRotationMatrix(frame));
    }
    g.dispose();
  }
  ring(p, r, thickness, c, rot = [Math.PI / 2, 0, 0]) {
    const g = new T.TorusGeometry(r, thickness, 8, r < 0.2 ? 24 : 32);
    this.piece(g, c, p, [1, 1, 1], rot);
    g.dispose();
  }
  finish(parent, existingMesh) {
    if (!this.shapes.length) return;
    const geom = mergeGeometries(this.shapes);
    const mesh = existingMesh ?? new T.Mesh(geom, surface);
    if (existingMesh) {
      // The horizon tracks the local sphere by reference for moving actors.
      if (mesh.geometry.boundingSphere) {
        geom.boundingSphere = mesh.geometry.boundingSphere;
        geom.computeBoundingSphere();
      }
      mesh.geometry.dispose();
      mesh.geometry = geom;
    } else {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.shapes.forEach((g) => g.dispose());
    this.shapes = [];
    return mesh;
  }
}
export function group(parent, p = [0, 0, 0]) {
  const g = new T.Group();
  g.position.set(...p);
  parent?.add(g);
  return g;
}
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function disposeTree(root) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  root.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    if (o.material && o.material !== surface) materials.add(o.material);
  });
  for (const g of geometries) g.dispose();
  for (const m of materials) {
    if (m.map) textures.add(m.map);
    m.dispose();
  }
  for (const t of textures) t.dispose();
}
