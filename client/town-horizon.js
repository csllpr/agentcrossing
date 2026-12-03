import * as T from 'three';
import { surface } from './geometry.js';

// The walkable neighbourhood stays flat. Farther north the displayed surface
// rolls away, bringing the skyline behind the local streets into view.
const curvature = 0.024;
const flatDepth = 5.2;
const drop = (depth) => curvature * Math.max(0, depth) ** 2;

function bendMaterial(material, northEdge) {
  const originalCompile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/north-horizon';
  material.onBeforeCompile = function (shader, renderer) {
    originalCompile.call(this, shader, renderer);
    shader.uniforms.townNorthEdge = northEdge;
    shader.vertexShader =
      'uniform float townNorthEdge;\n' +
      shader.vertexShader
        .replace(
          '#include <project_vertex>',
          `
        vec4 townWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          townWorld = instanceMatrix * townWorld;
        #endif
        townWorld = modelMatrix * townWorld;
        float townDepth = max(0.0, townNorthEdge - townWorld.z);
        townWorld.y -= ${curvature} * townDepth * townDepth;
        vec4 mvPosition = viewMatrix * townWorld;
        gl_Position = projectionMatrix * mvPosition;
      `,
        )
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = townWorld;')
        .replace(
          '#include <defaultnormal_vertex>',
          `#include <defaultnormal_vertex>
        vec3 townNormal = (vec4(transformedNormal, 0.0) * viewMatrix).xyz;
        vec4 townLocal = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          townLocal = instanceMatrix * townLocal;
        #endif
        float normalDepth = max(0.0, townNorthEdge - (modelMatrix * townLocal).z);
        townNormal.z -= ${2 * curvature} * normalDepth * townNormal.y;
        transformedNormal = mat3(viewMatrix) * townNormal;
      `,
        );
  };
}

// Scene-owned materials include water and foam with their own shader hooks.
// Only the shared Clay material needs a private copy for the town view.
export function townHorizon(scene, placements, actors) {
  const edge = { value: 0 },
    clay = surface.clone();
  const depth = new T.MeshDepthMaterial();
  bendMaterial(depth, edge);
  const visited = new Set();
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return;
    if (mesh.material === surface) mesh.material = clay;
    if (!visited.has(mesh.material)) {
      bendMaterial(mesh.material, edge);
      visited.add(mesh.material);
    }
    if (mesh.castShadow) mesh.customDepthMaterial = depth;
    // The terrain batches span the island. Individual models receive tighter
    // conservative bounds below, so meshes on the skyline never pop into view.
    mesh.frustumCulled = false;
  });
  scene.updateMatrixWorld(true);
  const bounds = [];
  const inverse = new T.Matrix3();
  function refresh(entry) {
    const { mesh, local, world, up } = entry;
    world.copy(local).applyMatrix4(mesh.matrixWorld);
    up.set(0, 1, 0).applyMatrix3(inverse.setFromMatrix4(mesh.matrixWorld).invert());
    entry.scale = up.length();
  }
  function track(root, moving) {
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const local = mesh.geometry.boundingSphere;
      mesh.boundingSphere = local.clone();
      mesh.frustumCulled = true;
      const entry = { mesh, local, world: new T.Sphere(), up: new T.Vector3(), scale: 1, moving };
      refresh(entry);
      bounds.push(entry);
    });
  }
  for (const root of placements.values()) track(root, false);
  for (const root of actors) track(root, true);
  function update(targetZ, playerZ) {
    // A remotely focused placement may be far from the player. Keep every
    // nearby conversation candidate on the flat section for ray picking.
    edge.value = Math.min(targetZ - flatDepth, playerZ - 3);
    for (const actor of actors) actor.updateWorldMatrix(true, true);
    for (const entry of bounds) {
      if (entry.moving) refresh(entry);
      const { mesh, local, world, up, scale } = entry;
      const d = edge.value - world.center.z;
      const offset = drop(d);
      mesh.boundingSphere.center.copy(local.center).addScaledVector(up, -offset);
      mesh.boundingSphere.radius = local.radius + (drop(d + world.radius) - offset) * scale;
    }
  }
  return { update, dispose: () => depth.dispose() };
}
