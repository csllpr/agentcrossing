import test from 'node:test';
import assert from 'node:assert/strict';
import { COTTAGE_STEP, onPlazaPath, plazaPaths } from '../content/plaza-paths.js';

const assets = [{ id: 'house', footprint: [4.8, 3.8] }];
const map = { width: 22, placements: [] };
const cottage = { assetId: 'house', x: -5, z: -3.5, rotation: 0 };

test('the plaza road holds its Z and width across the playable map and its scenery extension', () => {
  for (const span of [22, 46]) {
    const paths = plazaPaths(map, assets, span);
    assert.deepEqual(paths, [
      {
        width: 2.8,
        points: [
          [-span / 2, 2],
          [span / 2, 2],
        ],
      },
    ]);
    for (let x = -11; x <= 11; x++) {
      assert.ok(onPlazaPath(paths, x, 2));
      assert.ok(onPlazaPath(paths, x, 0.61));
      assert.ok(!onPlazaPath(paths, x, 0.59));
      assert.ok(!onPlazaPath(paths, x, 3.41));
    }
  }
});

test('moved and rotated cottages join the same road from their own front steps', () => {
  const turned = { assetId: 'house', x: 3, z: -4, rotation: 90 };
  const facingAway = { ...cottage, rotation: 180 };
  const paths = plazaPaths({ ...map, placements: [cottage, turned, facingAway] }, assets);
  assert.equal(paths.length, 4);
  assert.deepEqual(paths[1].points[0], [cottage.x + COTTAGE_STEP.x, cottage.z + COTTAGE_STEP.z]);
  const [x, z] = paths[2].points[0];
  assert.ok(Math.abs(x - (turned.x + COTTAGE_STEP.z)) < 1e-9);
  assert.ok(Math.abs(z - (turned.z - COTTAGE_STEP.x)) < 1e-9);
  for (const path of paths.slice(1)) {
    assert.equal(path.points.at(-1)[1], 2);
    for (let i = 1; i < path.points.length; i++) {
      const [x, z] = path.points[i];
      assert.ok(x === path.points[i - 1][0] || z === path.points[i - 1][1]);
    }
  }
  assert.ok(!onPlazaPath([paths[3]], facingAway.x, facingAway.z));
});

test('authored roads set their own ends and width, and cottage entries meet the nearest lane', () => {
  const map = {
    width: 32,
    placements: [cottage],
    terrain: { features: [{ id: 'lane', kind: 'road', x: 2, z: -4, width: 1.5, depth: 8 }] },
  };
  const paths = plazaPaths(map, assets);
  assert.deepEqual(paths[0].points, [
    [2, -8],
    [2, 0],
  ]);
  assert.equal(paths[0].width, 1.5);
  assert.equal(paths[1].points.at(-1)[0], 2);
  assert.equal(onPlazaPath(paths, 2, 0.25), false);
  map.terrain.features = [];
  assert.deepEqual(plazaPaths(map, assets), []);
});

test('a custom cottage recipe gets the same front-step approach as a built-in house', () => {
  const asset = { id: 'lighthouse-keepers-home', source: 'content/models/keepers-home.json',
    appearanceModel: 'cottage', footprint: [4.8, 3.8] };
  const instance = { ...cottage, assetId: asset.id, appearance: { style: 'coastal' } };
  assert.deepEqual(
    plazaPaths({ ...map, placements: [instance] }, [asset]),
    plazaPaths({ ...map, placements: [cottage] }, assets),
  );
});
