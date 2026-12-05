import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createAmbientOcclusion } from '../client/ambient-occlusion.js';

test('an interrupted GTAO geometry pass restores Play objects, render state, and camera layers', () => {
  const scene = new T.Scene();
  const background = scene.background = new T.Color(0xffd090);
  const lit = new T.MeshLambertMaterial();
  const geometry = new T.BoxGeometry();
  const prop = new T.Mesh(geometry, lit), water = new T.Mesh(geometry, lit);
  water.userData.omitWaterReflection = true;
  const hiddenFurnishing = new T.Mesh(geometry, lit);
  const room = new T.Group();
  room.visible = false;
  room.add(hiddenFurnishing);
  scene.add(prop, room, water);
  const camera = new T.OrthographicCamera();
  const beautyTarget = new T.WebGLRenderTarget(32, 20);
  let target = beautyTarget, alpha = 0.5, face = 2, level = 1;
  const clear = new T.Color(0x123456);
  const renderer = {
    extensions: { has: () => false },
    autoClear: true, autoClearColor: false, autoClearDepth: false,
    shadowMap: { autoUpdate: true, needsUpdate: true },
    getDrawingBufferSize: (size) => size.set(32, 20),
    getRenderTarget: () => target,
    setRenderTarget: (next, nextFace = 0, nextLevel = 0) => { target = next; face = nextFace; level = nextLevel; },
    getActiveCubeFace: () => face,
    getActiveMipmapLevel: () => level,
    getClearColor: (out) => out.copy(clear),
    getClearAlpha: () => alpha,
    setClearColor: (next, nextAlpha) => { clear.set(next); alpha = nextAlpha; },
    render(root) {
      assert.equal(root, scene);
      assert.equal(prop.material.isMeshNormalMaterial, true);
      assert.equal(water.visible, false);
      assert.equal(hiddenFurnishing.material, lit);
      assert.equal(this.shadowMap.autoUpdate, false);
      throw new Error('injected prepass failure');
    },
  };
  const horizon = { usesBend: () => false };
  const ao = createAmbientOcclusion(renderer, scene, horizon);
  const originalLayers = camera.layers.mask;
  ao.setEnabled(true);
  assert.throws(() => ao.update(camera), /injected prepass failure/);
  assert.equal(scene.background, background);
  assert.equal(prop.material, lit);
  assert.equal(water.material, lit);
  assert.equal(water.visible, true);
  assert.equal(room.visible, false);
  assert.equal(hiddenFurnishing.visible, true);
  assert.equal(target, beautyTarget);
  assert.equal(face, 2);
  assert.equal(level, 1);
  assert.equal(clear.getHex(), 0x123456);
  assert.equal(alpha, 0.5);
  assert.equal(renderer.autoClearColor, false);
  assert.equal(renderer.autoClearDepth, false);
  assert.equal(renderer.shadowMap.autoUpdate, true);
  assert.equal(renderer.shadowMap.needsUpdate, true);
  ao.setEnabled(false);
  assert.equal(camera.layers.mask, originalLayers);
  assert.equal(scene.children.length, 3);
  ao.update(camera);
  ao.dispose();
  lit.dispose(); geometry.dispose(); beautyTarget.dispose();
});

test('GTAO uses byte-packed filtering targets when floating-point attachments are unavailable', () => {
  const scene = new T.Scene();
  for (const floatRenderable of [false, true]) {
    const renderer = { extensions: { has: (id) => floatRenderable && id === 'EXT_color_buffer_float' } };
    const ao = createAmbientOcclusion(renderer, scene, {});
    ao.setEnabled(true);
    const { material } = scene.getObjectByName('Opaque surface occlusion');
    assert.equal(material.uniforms.field.value.type, floatRenderable ? T.HalfFloatType : T.UnsignedByteType);
    assert.equal(!!material.defines.AO_BYTE_STORAGE, !floatRenderable);
    ao.dispose();
    assert.equal(scene.children.length, 0);
  }
});
