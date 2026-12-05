import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createModel } from './models.js';
import { lighting, rendererFor } from './environment.js';
import { disposeTree } from './geometry.js';

export async function mountPreview(container, { asset, appearance, compact = false }) {
  let model = await createModel(asset, appearance);
  const scene = new T.Scene();
  const wrap = document.createElement('div');
  wrap.className = 'asset-orbit';
  wrap.style.cssText = 'width:100%;height:100%;position:relative;overflow:hidden';
  wrap.style.minHeight = compact ? '130px' : '260px';
  container.replaceChildren(wrap);
  let renderer;
  try {
    renderer = rendererFor(wrap);
  } catch (error) {
    disposeTree(model);
    wrap.remove();
    throw error;
  }
  renderer.domElement.className = 'preview-canvas';
  renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
  scene.background = new T.Color('#e9ecdc');
  lighting(scene);
  scene.add(model);
  if (!compact) {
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
  }
  const camera = new T.PerspectiveCamera(36, 1, 0.01, 140);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  const center = new T.Vector3(), size = new T.Vector3();
  const dims = document.createElement('span');
  function measure() {
    const box = new T.Box3().setFromObject(model);
    box.getCenter(center);
    box.getSize(size);
    const radius = size.length() / 2;
    controls.minDistance = radius * 0.75;
    controls.maxDistance = radius * 8;
    dims.textContent = size.toArray().map((n) => n.toFixed(2)).join(' × ') + ' m · X/Y/Z';
  }
  measure();
  const reset = () => {
    controls.target.copy(center);
    const direction = compact ? new T.Vector3(0.48, 0.3, 1.65) : new T.Vector3(1, 0.63, 1.54);
    const distance = Math.max(1, 1 / camera.aspect) * size.length() * (compact ? 1.6 : 1.625);
    camera.position.copy(center).addScaledVector(direction.normalize(), distance);
    controls.update();
  };
  const draw = () => renderer.render(scene, camera);
  controls.addEventListener('change', draw);
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:absolute;bottom:10px;left:10px;right:10px;display:flex;justify-content:space-between;align-items:center;gap:6px;pointer-events:none;font:600 11px var(--sans);color:#375044';
  if (!compact) {
    dims.style.cssText = 'background:#faf9eeed;padding:5px 8px;border-radius:5px';
    bar.append(dims);
  }
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Reset view';
  btn.style.cssText = 'margin-left:auto;pointer-events:auto;background:#fffdf3;color:#375044;border:1px solid #b8c5b3;border-radius:6px;padding:4px 7px;font:inherit';
  btn.onclick = reset;
  bar.append(btn);
  wrap.append(bar);
  let framed = false;
  const resize = () => {
    const { width, height } = wrap.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!framed) {
      reset();
      framed = true;
    }
    draw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(wrap);
  resize();
  let revision = 0;
  const cleanup = () => {
    revision++;
    observer.disconnect();
    controls.dispose();
    disposeTree(scene);
    renderer.dispose();
    renderer.forceContextLoss();
    wrap.remove();
  };
  cleanup.setAppearance = async (next) => {
    const request = ++revision;
    const replacement = await createModel(asset, next);
    if (request !== revision || !wrap.isConnected) {
      disposeTree(replacement);
      return;
    }
    scene.remove(model);
    disposeTree(model);
    model = replacement;
    scene.add(model);
    measure();
    draw();
  };
  return cleanup;
}
