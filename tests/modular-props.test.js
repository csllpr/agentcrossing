import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Color, Raycaster, Scene, Triangle, Vector3 } from 'three';
import { appearanceColor } from '../content/appearance.js';
import { COTTAGE_STEP } from '../content/plaza-paths.js';
import { buildingTime } from '../client/building-clock.js';
import { lighting } from '../client/environment.js';
import { Clay, disposeTree } from '../client/geometry.js';
import { createModel } from '../client/models.js';
import { placementViews } from '../client/placement-view.js';
import { townHorizon } from '../client/town-horizon.js';
import { stamp } from '../client/overhead-models.js';

async function assetRecord(id) {
  const source = 'content/models/' + id + '.json';
  const recipe = JSON.parse(await readFile(new URL('../' + source, import.meta.url), 'utf8'));
  return { id, source, recipe };
}

function containsColor(mesh, hex) {
  const { array } = mesh.geometry.getAttribute('color');
  const [r, g, b] = new Color(hex).toArray().map(Math.fround);
  for (let i = 0; i < array.length; i += 3)
    if (array[i] === r && array[i + 1] === g && array[i + 2] === b) return true;
  return false;
}

test('rounded actor and canopy casters keep silhouette errors below a sun shadow texel', () => {
  const { camera, mapSize } = lighting(new Scene()).shadow;
  const texel = Math.min((camera.right - camera.left) / mapSize.x, (camera.top - camera.bottom) / mapSize.y);
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), normal = new Vector3();
  for (const radius of [0.5, 1.3]) {
    const clay = new Clay();
    clay.ball([0, 0, 0], [radius, radius, radius], 'white');
    const [geometry] = clay.shapes;
    const points = geometry.attributes.position;
    let maxError = 0;
    for (let i = 0; i < points.count; i += 3) {
      a.fromBufferAttribute(points, i);
      b.fromBufferAttribute(points, i + 1);
      c.fromBufferAttribute(points, i + 2);
      // In the face-normal direction the ideal sphere reaches exactly radius.
      Triangle.getNormal(a, b, c, normal);
      maxError = Math.max(maxError, radius - normal.dot(a));
    }
    assert.ok(maxError < texel, `Radius ${radius} m has a ${maxError} m silhouette error`);
    geometry.dispose();
  }
});

test('renovating a shared cottage keeps its twin, shadow and window lighting in the scene', async () => {
  const house = await assetRecord('house');
  const placements = [{ assetId: house.id }, { assetId: house.id }];
  const [home, twin] = await placementViews(placements, [house]);
  const scene = new Scene();
  scene.add(home.root, twin.root);
  const horizon = townHorizon(scene, [home.root, twin.root], [], { width: 28, depth: 20 });
  const original = twin.root.children[0].children[0];
  assert.equal(home.root.children[0].children[0].geometry, original.geometry);
  let disposed = false;
  original.geometry.addEventListener('dispose', () => { disposed = true; });
  placements[0].appearance = { style: 'coastal', roofColor: 'plum' };
  assert.ok(home.update());
  horizon.track(home.root, false);
  const [facade, windows] = home.root.children[0].children;
  assert.ok(containsColor(facade, appearanceColor('plum')));
  assert.equal(facade.customDepthMaterial, original.customDepthMaterial);
  buildingTime(scene)(0, 1);
  assert.equal(windows.material.emissiveIntensity, 0.8);
  assert.equal(disposed, false);
  assert.equal(twin.update(), false);
  assert.equal(twin.root.children[0].children[0], original);
  horizon.dispose();
  disposeTree(scene);
});

test('all house styles retain the navigable front step and illuminated window panes', async () => {
  const asset = await assetRecord('house');
  const counts = new Set();
  const cast = new Raycaster(new Vector3(COTTAGE_STEP.x, 1, COTTAGE_STEP.z), new Vector3(0, -1, 0));
  for (const style of ['cottage', 'coastal', 'timber']) {
    const model = await createModel(asset, { style, roofColor: 'indigo', wallColor: 'linen' });
    const [facade, panes] = model.children;
    counts.add(facade.geometry.getAttribute('position').count);
    assert.ok(containsColor(facade, appearanceColor('indigo')));
    assert.ok(containsColor(facade, appearanceColor('linen')));
    assert.ok(containsColor(panes, asset.recipe.glass));
    buildingTime(model)(0, 1);
    assert.equal(panes.material.emissiveIntensity, 0.8);
    const step = cast.intersectObject(facade)[0];
    assert.ok(Math.abs(step.point.y - 0.19) < 0.001);
    disposeTree(model);
  }
  assert.equal(counts.size, 3);
});

test('window decoration changes geometry independently of roof style', async () => {
  const asset = await assetRecord('sage-cottage');
  const counts = new Set();
  for (const decoration of ['plain', 'shutters', 'flowers']) {
    const model = await createModel(asset, { style: 'timber', decoration });
    const [facade] = model.children;
    assert.equal(containsColor(facade, '#799e65'), decoration === 'flowers');
    counts.add(facade.geometry.getAttribute('position').count);
    disposeTree(model);
  }
  assert.equal(counts.size, 3);
});

test('prop dyes change their designated part in game and overhead views', async () => {
  for (const [id, channel, fixedColor] of [
    ['park-bench', 'wood', 'iron'], ['market-stall', 'stripe', 'canvas'],
    ['waypost', 'boards', 'wood'], ['watering-can', 'metal', 'rim'],
  ]) {
    const asset = await assetRecord(id);
    const channelColor = asset.recipe[channel];
    const originalColor = Array.isArray(channelColor) ? channelColor[0] : channelColor;
    const original = await createModel(asset);
    const look = { dyeColor: 'plum' };
    const painted = await createModel(asset, look);
    const [paintedMesh] = painted.children;
    assert.ok(containsColor(original.children[0], originalColor));
    assert.ok(!containsColor(paintedMesh, originalColor));
    assert.ok(containsColor(paintedMesh, asset.recipe[fixedColor]));
    assert.ok(containsColor(paintedMesh, appearanceColor('plum')));
    assert.deepEqual(paintedMesh.geometry.attributes.position.array, original.children[0].geometry.attributes.position.array);
    assert.ok(stamp(asset, look).includes(appearanceColor('plum')));
    disposeTree(original);
    disposeTree(painted);
  }
});
