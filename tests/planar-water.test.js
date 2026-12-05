import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { aimWaterMirror } from '../client/planar-water.js';

for (const [name, camera] of [
  ['perspective', new T.PerspectiveCamera(65, 16 / 9, 0.055, 180)],
  ['orthographic', new T.OrthographicCamera(-12, 12, 6.75, -6.75, 0.1, 180)],
]) {
  test(name + ' water mirror registers the pier and clips by height on the curved bank', () => {
    camera.position.set(4, 5.8, 22);
    camera.lookAt(0, 0.8, 0);
    camera.updateMatrixWorld();
    const mirror = camera.clone();
    const sea = 0.4;
    const clipScale = aimWaterMirror(mirror, camera, sea);
    // Beyond the bend, the displayed deck can be below the map's flat sea level.
    const drop = 1.8;
    for (const height of [-0.5, 0, 1.2]) {
      const virtual = new T.Vector4(-5, sea + height + drop, -7, 1)
        .applyMatrix4(mirror.matrixWorldInverse).applyMatrix4(mirror.projectionMatrix);
      virtual.z -= clipScale * drop;
      const expected = new T.Vector3(-5, sea - height - drop, -7).project(camera);
      assert.ok(Math.abs(-virtual.x / virtual.w - expected.x) < 1e-9);
      assert.ok(Math.abs(virtual.y / virtual.w - expected.y) < 1e-9);
      assert.ok(Math.abs(virtual.z + virtual.w - clipScale * height) < 1e-9);
      assert.ok(clipScale > 0, 'above-water geometry survives the mirror near plane');
    }
  });
}

test('looking up away from water produces no oblique capture', () => {
  for (const camera of [
    new T.PerspectiveCamera(65, 16 / 9, 0.055, 180),
    new T.OrthographicCamera(-12, 12, 6.75, -6.75, 0.1, 180),
  ]) {
    camera.position.set(0, 2, 0);
    camera.lookAt(0, 12, -1);
    camera.updateMatrixWorld();
    const mirror = camera.clone();
    assert.equal(aimWaterMirror(mirror, camera, 0), 0);
    assert.ok(mirror.projectionMatrix.elements.every(Number.isFinite));
  }
});
