import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, MeshBasicMaterial, Raycaster, Scene, Vector3 } from 'three';
import { buildTerrainContours } from '../client/terrain-contours.js';
import { addTerrainFaces } from '../client/terrain-faces.js';
import { waterGeometry } from '../client/island-water.js';

const { maps } = JSON.parse(readFileSync(new URL('../content/data/project.json', import.meta.url)));

test('Cockle Beach keeps its waterline through both camera bends', () => {
  const map = maps.find((m) => m.id === 'alder-bay');
  const { top, xs, zs } = buildTerrainContours(map);
  const sea = map.terrain.seaLevel;
  // Look north from the south bank and across the harbour from the east bank
  // at the strongest available curve. Mid-edge heights follow GPU interpolation.
  for (const bend of [
    (x, z) => -0.048 * Math.max(0, 39.2 - z) ** 2,
    (x, z) => -0.012 * Math.max(0, Math.hypot(x - 49, z - 46) - 12) ** 2,
  ]) {
    const water = new Mesh(waterGeometry(map, xs, zs, map.width + 32, map.depth + 32), new MeshBasicMaterial());
    const p = water.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, sea + bend(p.getX(i), p.getZ(i)));
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    const seen = new Set();
    for (const triangle of top) {
      for (const [i, a] of triangle.entries()) {
        const b = triangle[(i + 1) % 3];
        if ((a.y - sea) * (b.y - sea) > 0 || a.y === b.y) continue;
        const t = (sea - a.y) / (b.y - a.y);
        const x = a.x + t * (b.x - a.x), z = a.z + t * (b.z - a.z);
        const key = [x.toFixed(4), z.toFixed(4)].join();
        if (seen.has(key)) continue;
        seen.add(key);
        ray.ray.origin.set(x, sea + 1, z);
        const hit = ray.intersectObject(water)[0];
        const sand = sea + (1 - t) * bend(a.x, a.z) + t * bend(b.x, b.z);
        assert.ok(hit && Math.abs(hit.point.y - sand) < 0.02, 'Detached water at ' + key);
      }
    }
    assert.ok(seen.size > 0);
    water.geometry.dispose();
    water.material.dispose();
  }
});

for (const mapId of ['garden-plaza', 'alder-bay']) {
  test(mapId + ' keeps the foam ribbon facing up through inside bends', () => {
    const map = maps.find((record) => record.id === mapId);
    const { edges } = buildTerrainContours(map);
    const scene = new Scene();
    addTerrainFaces(scene, map, edges, { value: 0 });
    const wash = scene.getObjectByName('Bank wash').geometry;
    const p = wash.attributes.position;
    const indices = wash.index.array;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.subarray(i, i + 3);
      const area = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a))
        - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a));
      assert.ok(area >= -1e-6, 'Folded waterline at ' + p.getX(a) + ', ' + p.getZ(a));
    }
  });
}

test('cliff profiles meet the full height of the adjoining bank at three-way junctions', () => {
  const map = { width: 12, depth: 12, terrain: { seaLevel: 0, baseHeight: 1.2, features: [
    { kind: 'height', x: -3, z: -3, width: 6, depth: 6, rise: 2 },
    { kind: 'height', x: -1, z: 1, width: 2, depth: 2, rise: 1 },
    { kind: 'river', x: 2, z: -4, width: 4, depth: 4 },
  ] } };
  const { edges } = buildTerrainContours(map);
  // At each junction, follow the three separate faces into their common
  // vertical seam. Every layer must reach the same X/Z at that end.
  for (const [u, v] of [[0, -2], [-6, 0], [-2, 0], [0, 0]]) {
    const incident = edges.filter(({ a, b }) => a.u === u && a.v === v || b.u === u && b.v === v);
    assert.equal(incident.length, 3);
    for (const edge of incident) {
      const atStart = edge.a.u === u && edge.a.v === v;
      const point = atStart ? edge.a : edge.b;
      const scene = new Scene();
      addTerrainFaces(scene, map, [edge], { value: 0 });
      const p = scene.getObjectByName('Turf, rock and sand banks').geometry.attributes.position;
      const count = p.count / 2, offset = atStart ? 0 : count;
      for (let i = offset; i < offset + count; i++) {
        assert.ok(Math.hypot(p.getX(i) - point.x, p.getZ(i) - point.z) < 1e-5);
      }
      const bottom = p.getY(offset + count - 1);
      assert.ok(Math.abs(p.getY(offset) - point.y) < 1e-5 && bottom <= point.lower + 1e-5);
    }
  }
});
