import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY_RADIUS, containsFeature, groundHeight } from '../content/terrain.js';
import { buildTerrainContours } from '../client/terrain-contours.js';
import { sampleBeaches } from '../client/beach.js';
import { bakeWaterField } from '../client/island-water.js';

const feature = (kind, x, z, width, depth, extra = {}) => ({ kind, x, z, width, depth, ...extra });
const mapWith = (...features) => ({ width: 20, depth: 16, terrain: { baseHeight: 1.2, seaLevel: -0.1, features } });
const length = ({ a, b }) => Math.hypot(b.u - a.u, b.v - a.v);
const key = (p) => [p.x, p.y, p.z].join();
const distance = (p) => Math.hypot(p.x - p.u, p.z - p.v);

test('sand and shallow water sample the walking surface across the waterline', () => {
  const map = mapWith(
    feature('slope', 0, 0, 20, 16, { id: 'beach', rise: -1.7, uphill: 'north' }),
    feature('height', -4, 4, 2, 8, { id: 'bluff', rise: 1 }),
    feature('river', 4, 4, 2, 8, { id: 'channel' }),
  );
  const beach = new Map();
  sampleBeaches(map, 20, 16, 20, 16, (_, elevation, x, z) => beach.set([x, z].join(), elevation));
  assert.ok(beach.get('0.5,3.5') > 0);
  assert.ok(beach.get('0.5,7.5') < 0);
  assert.equal(beach.get('0.5,7.5'), groundHeight(map, 0.5, 7.5) - map.terrain.seaLevel);
  assert.ok(!beach.has('-4.5,7.5') && !beach.has('4.5,7.5'));
});

test('a lowered terrace meets both the ocean and its walkable approach', () => {
  const map = mapWith(
    feature('slope', 0, 2, 20, 4, { uphill: 'north', rise: -1 }),
    feature('height', 0, 6, 20, 4, { rise: -1 }),
  );
  const { top, edges } = buildTerrainContours(map);
  const base = map.terrain.baseHeight;
  assert.deepEqual([0, 2, 4, 8].map((z) => groundHeight(map, 0, z)), [base, base - 0.5, base - 1, base - 1]);
  for (const p of top.flat()) assert.equal(p.y, groundHeight(map, p.u, p.v));
  const shore = edges.filter(({ a, b }) => a.v === 8 && b.v === 8);
  assert.ok(shore.length > 0);
  for (const { kind, a, b } of shore) {
    assert.equal(kind, 'coast');
    for (const p of [a, b]) {
      assert.equal(p.y, base - 1);
      assert.equal(p.lower, map.terrain.seaLevel);
    }
  }
  assert.ok(edges.every(({ kind }) => kind !== 'cliff'));
});

test('a dry sand terrace crossing a beach keeps its material in either record order', () => {
  const ramp = feature('slope', 0, 0, 20, 16, { id: 'beach', rise: -2.4, uphill: 'north' });
  const bar = feature('height', 0, 2, 4, 1, { id: 'sandbar', rise: -1.1 });
  for (const features of [[ramp, bar], [bar, ramp]]) {
    const map = mapWith(...features);
    const beach = [];
    sampleBeaches(map, 4, 7, 4, 7, (index, elevation, x, z) => {
      assert.ok(index >= 0 && index < 28);
      if (z === 2) beach.push(elevation);
    });
    assert.equal(beach.length, 4);
    assert.ok(beach.every((elevation) => Math.abs(elevation - 0.2) < 1e-8));
  }
});

test('overlapping beach slopes keep their crease through the top mesh and its exposed banks', () => {
  const map = mapWith(
    feature('slope', 0, 0, 20, 16, { id: 'beach', rise: -2.4, uphill: 'north' }),
    feature('slope', 0, 0, 20, 16, { id: 'flank', rise: -2.1, uphill: 'east' }),
    feature('height', 0, 0, 20, 16, { id: 'shelf', rise: -1.8 }),
    feature('river', 0, 0, 2, 16, { id: 'channel' }),
  );
  const { top, edges } = buildTerrainContours(map);
  let area = 0;
  for (const [a, b, c] of top) {
    const twiceArea = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    assert.ok(twiceArea > 0);
    area += twiceArea / 2;
    const x = (a.x + b.x + c.x) / 3, z = (a.z + b.z + c.z) / 3;
    assert.ok(Math.abs((a.y + b.y + c.y) / 3 - groundHeight(map, x, z)) < 1e-8);
  }
  assert.ok(Math.abs(area - 18 * 16) < 1e-8, 'every patch of the floor is drawn once');
  for (const { a, b } of edges) {
    assert.ok(Math.abs((a.y + b.y) / 2 - groundHeight(map, (a.u + b.u) / 2, (a.v + b.v) / 2)) < 1e-8);
  }
});

test('the surf follows seabed depth where a shallow shelf meets an opaque river', () => {
  const map = mapWith(
    feature('slope', 0, 0, 20, 16, { id: 'beach', rise: -2.3, uphill: 'north' }),
    feature('river', 4, 4, 2, 8, { id: 'channel' }),
  );
  const { texture, spanX, spanZ } = bakeWaterField(map, []);
  const { data, width, height } = texture.image;
  const sample = (x, z) => {
    const col = Math.floor((x / spanX + 0.5) * width), row = Math.floor((z / spanZ + 0.5) * height);
    const i = 4 * (row * width + col);
    return { depth: data[i + 2], opacity: data[i + 3] };
  };
  const shore = sample(0, 1.3), wading = sample(0, 3), deep = sample(0, 7);
  assert.equal(sample(0, 0).opacity, 0, 'the wet sand has no opacity step at the waterline');
  assert.ok(shore.opacity < wading.opacity && wading.opacity < deep.opacity);
  assert.equal(deep.opacity, 255);
  assert.equal(sample(4, 3).opacity, 255);
  const nearChannel = sample(2.7, 3);
  assert.equal(nearChannel.depth, wading.depth, 'open water does not move the foam line onto the cut');
  assert.ok(nearChannel.opacity > wading.opacity);
});

test('the cut surface and continuous banks share their rim across bends and river mouths', () => {
  const map = mapWith(feature('river', 0, -3, 2, 10), feature('river', 2, 1, 6, 2));
  const mesh = buildTerrainContours(map);
  const top = new Set(mesh.top.flat().map(key));
  const joins = new Map();
  let coast = 0, bank = 0;
  for (const edge of mesh.edges) {
    if (edge.kind === 'coast') coast += length(edge);
    else bank += length(edge);
    for (const p of [edge.a, edge.b]) {
      assert.ok(top.has(key(p)), 'Side wall uses the same point as the top');
      assert.equal(p.lower, map.terrain.seaLevel);
      assert.ok(distance(p) <= BODY_RADIUS + 1e-8);
      const ends = joins.get(key(p)) || [];
      ends.push(p);
      joins.set(key(p), ends);
    }
  }
  // A two-metre opening in the 72 m perimeter. The overlapping elbow
  // adds 8 m of exposed waterline; its interior has no wall or foam.
  assert.ok(Math.abs(coast - 70) < 1e-7);
  assert.ok(Math.abs(bank - 30) < 1e-7);
  for (const endpoints of joins.values()) {
    assert.equal(endpoints.length, 2);
    const [a, b] = endpoints;
    assert.ok(Math.hypot(a.nx, a.nz) >= 0.99);
    assert.deepEqual([a.nx, a.nz, a.bankWidth], [b.nx, b.nz, b.bankWidth]);
  }
  const atCorner = (p) => p.u === -10 && p.v === -8;
  const before = mesh.edges.find((e) => atCorner(e.b));
  const after = mesh.edges.find((e) => atCorner(e.a));
  const heading = (e) => Math.atan2(e.b.z - e.a.z, e.b.x - e.a.x);
  assert.ok(Math.cos(heading(after) - heading(before)) > Math.cos(Math.PI / 12), 'Bend joins within 15 degrees');
  const corner = after.a;
  assert.ok(corner.x > -9.9 && corner.z > -7.9, 'Shore turns inward at the island corner');
  for (const [a, b, c] of mesh.top) {
    assert.ok((b.z - a.z) * (c.x - a.x) > (b.x - a.x) * (c.z - a.z), 'All triangles face up');
  }
});

test('flush decks and slope-to-terrace joins retain their exact playable surfaces', () => {
  const terrace = feature('height', 0, -4, 8, 4, { rise: 2 });
  const ramp = feature('slope', 0, 0, 2, 4, { rise: 2, uphill: 'north' });
  const bridge = feature('bridge', 6, 0, 2, 2);
  const river = feature('river', 6, 0, 2, 16);
  const { top, edges } = buildTerrainContours(mapWith(terrace, ramp, river, bridge));
  for (const p of top.flat()) {
    if (containsFeature(bridge, p.u, p.v) || containsFeature(ramp, p.u, p.v)) {
      assert.deepEqual([p.x, p.z], [p.u, p.v]);
    }
  }
  const cliffs = edges.filter((e) => e.kind === 'cliff');
  assert.ok(cliffs.length > 0);
  assert.equal(cliffs.some(({ a, b }) => a.v === -2 && b.v === -2 && Math.abs((a.u + b.u) / 2) < 1), false);
  assert.equal(cliffs.some(({ a, b }) => a.v === 2 && b.v === 2 && Math.abs((a.u + b.u) / 2) < 1), false);
  assert.ok(cliffs.every((e) => distance(e.a) <= 0.13 + 1e-8 && distance(e.b) <= 0.13 + 1e-8));
  const landing = edges.filter((e) => e.kind === 'river' && Math.abs((e.a.v + e.b.v) / 2) < 1);
  assert.ok(landing.length > 0);
  assert.ok(landing.every((e) => distance(e.a) === 0 && distance(e.b) === 0));
});

test('even a narrow stream leaves room for water between the side profiles', () => {
  const { edges } = buildTerrainContours(mapWith(feature('river', 2, 0, 0.025, 16)));
  const banks = edges.filter((e) => e.kind === 'river');
  assert.ok(banks.length > 0);
  for (const { a, b } of banks) {
    assert.ok(a.bankWidth > 0 && a.bankWidth < 0.0125);
    assert.ok(b.bankWidth > 0 && b.bankWidth < 0.0125);
  }
});
