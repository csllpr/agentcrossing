import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createModel } from './models.js';
import { lighting, rendererFor } from './environment.js';
import { disposeTree } from './geometry.js';

export async function mountPreview(container, { asset }) {
  const model = await createModel(asset);
  const scene = new T.Scene(),
    box = new T.Box3().setFromObject(model),
    size = box.getSize(new T.Vector3());
  const center = box.getCenter(new T.Vector3()),
    radius = size.length() / 2;
  const wrap = document.createElement('div');
  wrap.className = 'asset-orbit';
  wrap.style.cssText = 'width:100%;height:100%;min-height:260px;position:relative;overflow:hidden';
  container.replaceChildren(wrap);
  const renderer = rendererFor(wrap);
  renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
  scene.background = new T.Color('#e9ecdc');
  lighting(scene);
  scene.add(model);
  const grid = new T.GridHelper(36, 72, 0xa7b4a3, 0xcbd4be);
  grid.position.y = -0.008;
  scene.add(grid);
  const marker = new T.Mesh(
    new T.RingGeometry(0.083, 0.11, 30),
    new T.MeshBasicMaterial({ color: 0xaf653c, depthTest: false }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.renderOrder = 2;
  scene.add(marker);
  const camera = new T.PerspectiveCamera(36, 1, 0.01, 140);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = radius * 0.75;
  controls.maxDistance = radius * 8;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  const reset = () => {
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(new T.Vector3(1, 0.63, 1.54).normalize(), radius * 3.25);
    controls.update();
  };
  reset();
  const draw = () => {
    renderer.render(scene, camera);
  };
  controls.addEventListener('change', draw);
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:absolute;bottom:12px;left:12px;right:12px;display:flex;justify-content:space-between;align-items:center;gap:6px;pointer-events:none;font:600 11px var(--sans);color:#375044';
  const dims = document.createElement('span');
  dims.textContent =
    size
      .toArray()
      .map((n) => n.toFixed(2))
      .join(' × ') + ' m · X/Y/Z';
  dims.style.cssText = 'background:#faf9eeed;padding:5px 8px;border-radius:5px';
  const btn = document.createElement('button');
  btn.textContent = 'Reset view';
  btn.style.cssText =
    'pointer-events:auto;background:#fffdf3;color:#375044;border:1px solid #b8c5b3;border-radius:6px;padding:5px 8px';
  btn.onclick = reset;
  bar.append(dims, btn);
  wrap.append(bar);
  const resize = () => {
    const { width, height } = wrap.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(wrap);
  resize();
  return () => {
    observer.disconnect();
    controls.dispose();
    disposeTree(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    wrap.remove();
  };
}
