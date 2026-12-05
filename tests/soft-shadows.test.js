import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { compileSoftShadows, setSoftShadows } from '../client/soft-shadows.js';

test('contact-hardening shadows use the Play camera depth range and leave other renderers on PCF', () => {
  const play = { shadowMap: { type: T.PCFShadowMap } };
  const preview = { shadowMap: { type: T.PCFShadowMap } };
  const sun = new T.DirectionalLight();
  Object.assign(sun.shadow.camera, { left: -17, right: 17, bottom: -15, top: 15, near: 1, far: 55 });
  const standardChunk = T.ShaderChunk.lights_fragment_begin;
  const source = T.ShaderLib.lambert.fragmentShader;
  function compile(renderer) {
    const shader = { fragmentShader: source, uniforms: {} };
    compileSoftShadows(shader, renderer);
    return shader;
  }

  setSoftShadows(true, play, sun);
  const enabled = compile(play);
  assert.equal(play.shadowMap.type, T.BasicShadowMap);
  assert.match(enabled.fragmentShader, /filteredSunShadow\( directionalShadowMap/);
  assert.deepEqual(enabled.uniforms.sunShadowMetric.value.toArray(), [1 / 34, 1 / 30, 54]);
  assert.equal(T.ShaderChunk.lights_fragment_begin, standardChunk);
  assert.equal(preview.shadowMap.type, T.PCFShadowMap);
  assert.equal(compile(preview).fragmentShader, source);

  setSoftShadows(false, play, sun);
  assert.equal(play.shadowMap.type, T.PCFShadowMap);
  assert.equal(compile(play).fragmentShader, source);
});
