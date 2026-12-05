// Run against a disposable Play host to exercise the lighting shaders on WebGL.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto(new URL('/games', process.env.PLAZA_URL || 'http://127.0.0.1:4173').href);
  const measurements = await page.evaluate(async () => {
    const T = await import('three');
    const { createAmbientOcclusion } = await import('/client/ambient-occlusion.js');
    const width = 320, height = 200;
    const renderer = new T.WebGLRenderer();
    renderer.setSize(width, height);
    const samples = Math.min(4, renderer.capabilities.maxSamples);
    const single = new T.WebGLRenderTarget(width, height);
    const multisampled = new T.WebGLRenderTarget(width, height, { samples });
    const scene = new T.Scene();
    const slope = new T.Group();
    slope.position.z = -2.4;
    slope.rotation.set(0.43, 0.55, 0.09);
    scene.add(slope);
    function addMesh(geometry, color, x, y, z) {
      const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ color }));
      mesh.position.set(x, y, z);
      slope.add(mesh);
      return mesh;
    }
    addMesh(new T.PlaneGeometry(2.4, 1.4), 0xff0000, 0, 0, 0);
    addMesh(new T.BoxGeometry(0.55, 1, 0.4), 0x00ff00, 0.25, 0, 0.2);
    const excluded = addMesh(new T.PlaneGeometry(0.25, 0.45), 0x0000ff, -0.22, 0, 0.22);
    excluded.userData.omitAmbientOcclusion = true;

    function draw(camera, target) {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const pixels = new Uint8Array(width * height * 4);
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      return pixels;
    }
    const measurements = [];
    const supports = renderer.extensions.has.bind(renderer.extensions);
    for (const forceBytes of [false, true]) {
      renderer.extensions.has = (name) => !(forceBytes && name.startsWith('EXT_color_buffer_')) && supports(name);
      const ao = createAmbientOcclusion(renderer, scene, { usesBend: () => false });
      const cameras = [
        new T.OrthographicCamera(-1.6, 1.6, 1, -1, 0.1, 180),
        new T.PerspectiveCamera(65, width / height, 0.055, 180),
      ];
      for (const camera of cameras) {
        const regular = draw(camera, multisampled);
        ao.setEnabled(true);
        ao.update(camera);
        const reference = draw(camera, single);
        const actual = draw(camera, multisampled);
        let maxReceiverError = 0, maxExcludedError = 0, shadowedReceiver = 0, excludedPixels = 0;
        const stride = 4 * width;
        for (let i = stride; i < regular.length - stride; i += 4) {
          // Only compare receiver interiors. MSAA mixes colours at silhouettes.
          if ([i, i - 4, i + 4, i - stride, i + stride].every((j) => regular[j] === 255)) {
            if (reference[i] < 247) shadowedReceiver++;
            maxReceiverError = Math.max(maxReceiverError, Math.abs(reference[i] - actual[i]));
          }
          if (regular[i + 2] === 255) {
            excludedPixels++;
            maxExcludedError = Math.max(maxExcludedError, 255 - actual[i + 2]);
          }
        }
        measurements.push({ camera: camera.type, forceBytes, samples, shadowedReceiver, excludedPixels, maxReceiverError, maxExcludedError });
        ao.setEnabled(false);
      }
    }
    single.dispose(); multisampled.dispose();
    scene.traverse((mesh) => { mesh.geometry?.dispose(); mesh.material?.dispose(); });
    renderer.dispose();
    return measurements;
  });
  for (const metrics of measurements) {
    assert.ok(metrics.samples >= 2, 'A multisample framebuffer is required');
    assert.ok(metrics.shadowedReceiver > 100 && metrics.excludedPixels > 100, JSON.stringify(metrics));
    assert.ok(metrics.maxReceiverError <= 2 && metrics.maxExcludedError <= 1, JSON.stringify(metrics));
  }
  console.table(measurements);

  const edges = await page.evaluate(async () => {
    const T = await import('three');
    const { compileSoftShadows, setSoftShadows } = await import('/client/soft-shadows.js');
    // Eight display pixels per shadow texel expose steps in a sub-texel filter.
    const width = 512, height = 64;
    const renderer = new T.WebGLRenderer();
    renderer.shadowMap.enabled = true;
    const target = new T.WebGLRenderTarget(width, height);
    renderer.setRenderTarget(target);
    const scene = new T.Scene(), sun = new T.DirectionalLight(0xffffff, Math.PI * 0.9);
    sun.position.set(0, 0, 2);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 4 });
    sun.shadow.mapSize.set(64, 64);
    sun.shadow.camera.layers.enable(1);
    scene.add(sun, sun.target);
    const plane = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshLambertMaterial());
    plane.material.onBeforeCompile = compileSoftShadows;
    plane.receiveShadow = true;
    scene.add(plane);
    const blocker = new T.Mesh(new T.BoxGeometry(1, 2, 0.002), new T.MeshBasicMaterial());
    blocker.layers.set(1); // Only the light sees the caster.
    blocker.castShadow = true;
    scene.add(blocker);
    const camera = new T.OrthographicCamera(-1, 1, 0.125, -0.125, 0.1, 5);
    camera.position.z = 2;
    setSoftShadows(true, renderer, sun);
    function measure(gap) {
      blocker.position.set(-0.5, 0, gap);
      renderer.render(scene, camera);
      const pixels = new Uint8Array(128 * 4);
      renderer.readRenderTargetPixels(target, width / 2 - 64, height / 2, 128, 1, pixels);
      const row = pixels.filter((_, i) => i % 4 === 0);
      const intermediate = row.filter((v) => v > row[0] + 4 && v < row.at(-1) - 4);
      return { width: intermediate.length, levels: new Set(intermediate).size };
    }
    const edges = { contact: measure(0.03), raised: measure(0.95) };
    target.dispose();
    for (const mesh of [plane, blocker]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    sun.shadow.dispose();
    renderer.dispose();
    return edges;
  });
  assert.ok(edges.contact.width >= 6 && edges.contact.width <= 10, JSON.stringify(edges));
  assert.ok(edges.raised.width > edges.contact.width * 2, JSON.stringify(edges));
  assert.ok(edges.raised.levels > edges.raised.width * 0.8, JSON.stringify(edges));
  console.table(edges);
} finally {
  await browser.close();
}
