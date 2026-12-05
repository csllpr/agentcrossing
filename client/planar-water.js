import * as T from 'three';

// Opaque terrain, banks, structures and characters opt into this camera layer.
export const WATER_REFLECTION_LAYER = 1;

const forward = new T.Vector3();
const waterPlane = new T.Plane(), clipPlane = new T.Vector4(), corner = new T.Vector4();
export function aimWaterMirror(mirror, camera, height) {
  camera.getWorldPosition(mirror.position);
  mirror.position.y = 2 * height - mirror.position.y;
  camera.getWorldDirection(forward);
  forward.y *= -1;
  mirror.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  mirror.up.y *= -1;
  mirror.lookAt(forward.add(mirror.position));
  mirror.near = camera.near;
  mirror.far = camera.far;
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  // A reflected right-handed camera reverses the screen's horizontal axis.
  mirror.projectionMatrix.elements[8] *= -1;
  mirror.projectionMatrix.elements[12] *= -1;
  const projection = mirror.projectionMatrix;
  mirror.projectionMatrixInverse.copy(projection).invert();
  // Make the water plane the near clip plane. Using the inverse projection
  // for the opposite far corner works with both perspective and orthographic W.
  waterPlane.normal.set(0, 1, 0);
  waterPlane.constant = -height;
  waterPlane.applyMatrix4(mirror.matrixWorldInverse);
  clipPlane.set(waterPlane.normal.x, waterPlane.normal.y, waterPlane.normal.z, waterPlane.constant);
  corner.set(Math.sign(clipPlane.x), Math.sign(clipPlane.y), 1, 1).applyMatrix4(mirror.projectionMatrixInverse);
  const extent = clipPlane.dot(corner);
  if (extent <= 0.000001) return 0; // The far frustum lies entirely below the reflecting plane.
  const scale = 2 / extent;
  clipPlane.multiplyScalar(scale);
  const e = projection.elements;
  e[2] = clipPlane.x - e[3];
  e[6] = clipPlane.y - e[7];
  e[10] = clipPlane.z - e[11];
  e[14] = clipPlane.w - e[15];
  mirror.projectionMatrixInverse.copy(projection).invert();
  return scale;
}

export function createWaterReflection(mesh) {
  const orthographic = new T.OrthographicCamera(), perspective = new T.PerspectiveCamera();
  for (const camera of [orthographic, perspective]) {
    camera.layers.set(WATER_REFLECTION_LAYER);
    camera.userData.waterReflection = true;
  }
  const size = new T.Vector2(), colour = new T.Color();
  const map = { value: null }, inverseScreen = { value: new T.Vector2() }, valid = { value: false };
  let horizon, target, lastFrame = -1;

  function render(renderer, scene, camera) {
    if (!target || camera.userData.waterReflection) return;
    const mirror = camera.isOrthographicCamera ? orthographic : perspective;
    const clipScale = aimWaterMirror(mirror, camera, mesh.position.y);
    valid.value = clipScale > 0 && mirror.position.y < mesh.position.y;
    if (!valid.value) return;
    renderer.getDrawingBufferSize(size);
    target.setSize(Math.max(1, Math.round(size.x / 3)), Math.max(1, Math.round(size.y / 3)));
    inverseScreen.value.set(1 / size.x, 1 / size.y);

    const background = scene.background;
    const previousTarget = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const alpha = renderer.getClearAlpha(), xr = renderer.xr.enabled;
    const autoReset = renderer.info.autoReset, autoClear = renderer.autoClear;
    const autoClearColour = renderer.autoClearColor, autoClearDepth = renderer.autoClearDepth;
    const shadowAuto = renderer.shadowMap.autoUpdate, shadowDirty = renderer.shadowMap.needsUpdate;
    renderer.getClearColor(colour);
    try {
      scene.background = null;
      renderer.setClearColor(0, 0);
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      renderer.info.autoReset = false;
      renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = true;
      renderer.setRenderTarget(target);
      horizon.setReflectionView(true, clipScale);
      renderer.render(scene, mirror);
      lastFrame = renderer.info.render.frame;
    } finally {
      horizon.setReflectionView(false);
      renderer.setRenderTarget(previousTarget, face, level);
      if (camera.viewport) renderer.state.viewport(camera.viewport);
      renderer.setClearColor(colour, alpha);
      renderer.autoClear = autoClear;
      renderer.autoClearColor = autoClearColour;
      renderer.autoClearDepth = autoClearDepth;
      renderer.info.autoReset = autoReset;
      renderer.shadowMap.autoUpdate = shadowAuto;
      renderer.shadowMap.needsUpdate = shadowDirty;
      renderer.xr.enabled = xr;
      scene.background = background;
    }
  }

  function enable(enabled, townHorizon) {
    if (enabled === !!target) return;
    horizon = townHorizon;
    horizon.setPlanarEnabled(enabled);
    if (enabled) {
      target = new T.WebGLRenderTarget(1, 1, { generateMipmaps: false });
      target.texture.name = 'Water reflection';
      map.value = target.texture;
      mesh.material.defines = { ...mesh.material.defines, PLANAR_WATER: 1 };
      mesh.onBeforeRender = render;
    } else {
      delete mesh.material.defines.PLANAR_WATER;
      mesh.onBeforeRender = T.Object3D.prototype.onBeforeRender;
      map.value = null;
      target.dispose();
      target = null;
      lastFrame = -1;
    }
    mesh.material.needsUpdate = true;
  }
  mesh.material.addEventListener('dispose', () => target?.dispose());
  return { map, inverseScreen, valid, enable, passes: (renderer) => Number(lastFrame === renderer.info.render.frame) };
}
