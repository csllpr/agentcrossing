import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { bakeCottageGrid, createCottageBounce } from '../client/cottage-bounce.js';

function shell(builder, floorColour = '#b2432f') {
  builder.box([0, -0.05, 0], [8, 0.1, 8], floorColour);
  builder.box([0, 3.05, 0], [8, 0.1, 8], '#d5cdaf');
  for (const side of [-1, 1]) {
    builder.box([side * 4, 1.5, 0], [0.1, 3, 8], '#d5cdaf');
    builder.box([0, 1.5, side * 4], [8, 3, 0.1], '#d5cdaf');
  }
  builder.box([0, 1.75, -3.8], [2, 1.3, 0.1], '#95c9cd');
  builder.aperture('window');
}

function irradiance(grid, x, y, z, direction) {
  const n = grid.resolution, atlas = grid.texture.image.data, sh = new T.SphericalHarmonics3();
  for (let k = 0; k < 27; k++) {
    const slice = Math.floor(k / 4) * (n.z + 2) + z + 1;
    const packed = atlas[((slice * n.y + y) * n.x + x) * 4 + k % 4];
    sh.coefficients[Math.floor(k / 3)].setComponent(k % 3, T.DataUtils.fromHalfFloat(packed));
  }
  return sh.getIrradianceAt(direction, new T.Vector3());
}

test('room probes resolve the window position and the first bounce off a coloured floor', () => {
  const red = bakeCottageGrid(8, shell);
  const blue = bakeCottageGrid(8, (b) => shell(b, '#2f43b2'));
  for (const bake of [red, blue]) bake.light(new T.Color(1, 1, 1), new T.Color(0, 0, 0));
  const towardWindow = new T.Vector3(0, 0, -1), towardFloor = new T.Vector3(0, -1, 0);
  assert.ok(irradiance(red.grid, 2, 1, 1, towardWindow).length() >
    2 * irradiance(red.grid, 2, 1, 3, towardWindow).length());
  const warm = irradiance(red.grid, 2, 1, 1, towardFloor);
  const cool = irradiance(blue.grid, 2, 1, 1, towardFloor);
  assert.ok(warm.x > cool.x && warm.z < cool.z);
  red.dispose();
  blue.dispose();
});

test('disabling cottage bounce releases the volume and restores the outdoor fill', () => {
  const scene = new T.Scene(), fill = new T.HemisphereLight();
  scene.add(fill);
  scene.fog = new T.Fog('#bfd0da', 20, 40);
  const bounce = createCottageBounce(scene);
  bounce.update({}, shell);
  const grid = scene.children.find((o) => o.isLightProbeGrid);
  let freed = false;
  grid.texture.addEventListener('dispose', () => { freed = true; });
  assert.equal(fill.visible, false);
  bounce.update({}, () => assert.fail('lighting-only updates must reuse the baked transport'));
  bounce.update(null);
  assert.equal(freed, true);
  assert.deepEqual(scene.children, [fill]);
  assert.equal(fill.visible, true);
});

test('room expansion and finish edits replace the atlas and pane mesh without stale scene objects', () => {
  const scene = new T.Scene(), outdoor = new T.HemisphereLight();
  scene.add(outdoor);
  scene.fog = new T.Fog(0xffffff, 20, 40);
  const bounce = createCottageBounce(scene);
  const liveGrid = () => scene.children.find((o) => o.isLightProbeGrid);
  const room = { expanded: false, finish: 'Honeycomb' };
  bounce.update(room, shell);
  for (const edit of [{ finish: 'Sea glass' }, { expanded: true }]) {
    const previous = liveGrid(), oldGlass = scene.children.find((o) => o.isMesh);
    let released = false;
    previous.texture.addEventListener('dispose', () => { released = true; });
    Object.assign(room, edit);
    bounce.update(room, shell);
    assert.equal(released, true);
    assert.equal(oldGlass.parent, null);
    assert.notEqual(liveGrid(), previous);
    assert.equal(scene.children.length, 4);
    assert.equal(outdoor.visible, false);
  }
  assert.equal(liveGrid().resolution.x, 7);
  bounce.dispose();
  assert.deepEqual(scene.children, [outdoor]);
});
