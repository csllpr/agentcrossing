import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, Matrix4, Scene } from 'three';
import { createContactShading } from '../client/contact-shading.js';
import { disposeTree } from '../client/geometry.js';

function setup(features = []) {
  const scene = new Scene(), player = new Group(), residents = [];
  const world = {
    map: { width: 20, depth: 20, terrain: { baseHeight: 1, seaLevel: 0, features } },
    player: { location: 'outdoors' },
    town: { revision: 0, state: { objects: [], changes: [] }, appearance: (a) => a },
    living: { account: (a) => a },
  };
  const update = createContactShading(scene, world, player, residents);
  const batch = () => scene.getObjectByName('Movable contact shading');
  const transform = (i) => {
    const matrix = new Matrix4();
    batch().getMatrixAt(i, matrix);
    return matrix.elements;
  };
  return { scene, world, player, residents, update, batch, transform };
}

test('contact plane follows the incline beneath a road, fades in the air and stays off open water', () => {
  const { scene, player, world, update, batch, transform } = setup([
    { id: 'ramp', kind: 'slope', x: 0, z: 0, width: 4, depth: 4, rise: 2, uphill: 'east' },
    { id: 'lane', kind: 'road', x: 0, z: 0, width: 4, depth: 4 },
    { id: 'river', kind: 'river', x: 4, z: 0, width: 2, depth: 8 },
    { id: 'deck', kind: 'bridge', x: 4, z: 2, width: 3, depth: 1 },
    { id: 'beach', kind: 'height', x: -5, z: 0, width: 2, depth: 2, rise: -1.2 },
  ]);
  player.position.y = 2;
  update(false);
  const [x, y] = transform(0);
  assert.equal(y / x, 0.5);
  assert.equal(batch().geometry.attributes.strength.getX(0), 1);
  const unshadowed = batch().material.uniforms.opacity.value;
  player.position.y += 0.2;
  update(true);
  assert.ok(batch().material.uniforms.opacity.value < unshadowed);
  const lifted = batch().geometry.attributes.strength.getX(0);
  assert.ok(lifted > 0 && lifted < 1);
  player.position.y += 0.3;
  update(true);
  assert.equal(batch().count, 0);
  for (const x of [4, -5, 11]) {
    player.position.set(x, 0, 0);
    update(true);
    assert.equal(batch().count, 0);
  }
  player.position.set(4, 1, 2);
  update(true);
  assert.ok(Math.abs(transform(0)[13] - 1.022) < 1e-5);
  world.town.state.changes = [{ id: 'deck', kind: 'bridge' }];
  update(true);
  assert.ok(Math.abs(transform(0)[13] - 1.094) < 1e-5);
  world.player.seat = { kind: 'chair' };
  update(true);
  assert.equal(batch().count, 0);
  disposeTree(scene);
});

test('furniture contacts follow edits, rooms, and subsequent residents without stale marks', () => {
  const { scene, world, player, residents, update, batch, transform } = setup();
  const chair = { kind: 'chair', location: 'room:home', x: 0, z: 0, width: 0.8, depth: 0.85, rotation: 0 };
  world.town.state.objects.push(chair);
  player.visible = false;
  update(true);
  assert.equal(batch().count, 0);
  world.player.location = chair.location;
  update(true);
  assert.equal(batch().count, 1);
  assert.ok(Math.abs(transform(0)[13] - 0.057) < 1e-5, 'sits on the raised rug');
  Object.assign(chair, { x: 3, rotation: 90 });
  world.town.revision++;
  update(true);
  assert.equal(batch().count, 1);
  assert.equal(transform(0)[12], 3);
  assert.ok(Math.abs(transform(0)[13] - 0.007) < 1e-5);
  assert.ok(Math.abs(transform(0)[0]) < 1e-5, 'footprint rotates with the furnishing');
  for (let i = 0; i < 9; i++) residents.push({ state: { location: chair.location }, model: new Group() });
  update(true);
  assert.equal(batch().count, 10);
  assert.equal(scene.children.length, 1);
  world.town.state.objects = [];
  world.town.revision++;
  residents[0].state.swimming = true;
  update(false);
  assert.equal(batch().count, 8);
  disposeTree(scene);
});

test('deferred contact uploads retain edited furniture and coalesce repeated actor updates', () => {
  const { scene, world, player, update, batch, transform } = setup();
  const chair = { kind: 'chair', location: 'outdoors', x: 0, z: 0, width: 0.8, depth: 0.85, rotation: 0 };
  world.town.state.objects.push(chair);
  update(true);
  const attributes = [batch().instanceMatrix, batch().geometry.attributes.strength];
  for (const attribute of attributes) attribute.clearUpdateRanges(); // Simulate a completed upload.
  update(true);
  for (const { itemSize, updateRanges } of attributes)
    assert.deepEqual(updateRanges, [{ start: itemSize, count: itemSize }]);

  chair.x = 2;
  world.town.revision++;
  for (let i = 0; i <= 120; i++) {
    player.position.z = i / 60;
    update(true);
  }
  for (const { itemSize, updateRanges } of attributes)
    assert.deepEqual(updateRanges, [{ start: 0, count: 2 * itemSize }]);
  assert.equal(transform(0)[12], chair.x);
  assert.equal(transform(1)[14], player.position.z);
  disposeTree(scene);
});
