import * as T from 'three';
import { surface } from './geometry.js';

// Both passes use the same deformation. A round flat area around the
// first-person player keeps distant buildings stationary when looking around.
const curveShader = `
  uniform bool radialCurve;
  uniform vec2 curveOrigin;
  uniform float curveEdge;
  uniform float curveStrength;
  vec3 curveAt(vec2 xz) {
    vec2 delta = xz - curveOrigin;
    float distanceAlong = radialCurve ? length(delta) : -delta.y;
    vec2 direction = radialCurve ? delta / max(distanceAlong, 0.0001) : vec2(0.0, -1.0);
    return vec3(direction, max(0.0, distanceAlong - curveEdge));
  }
`;
function bendMaterial(material, uniforms) {
  const originalCompile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '/world-curve';
  material.onBeforeCompile = function (shader, renderer) {
    originalCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      curveShader +
      shader.vertexShader
        .replace(
          '#include <project_vertex>',
          `
        vec4 townWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          townWorld = instanceMatrix * townWorld;
        #endif
        townWorld = modelMatrix * townWorld;
        float townDepth = curveAt(townWorld.xz).z;
        townWorld.y -= curveStrength * townDepth * townDepth;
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
        vec3 bend = curveAt((modelMatrix * townLocal).xz);
        townNormal.xz += 2.0 * curveStrength * bend.z * townNormal.y * bend.xy;
        transformedNormal = mat3(viewMatrix) * townNormal;
      `,
        );
  };
}

// Scene-owned materials include water and foam with their own shader hooks.
// Only the shared Clay material needs a private copy for the town view.
export function townHorizon(scene, placements, actors, map) {
  const uniforms = {
    curveEdge: { value: 0 },
    curveStrength: { value: 0 },
    curveOrigin: { value: new T.Vector2() },
    radialCurve: { value: false },
  };
  const large = Math.max(map.width, map.depth) > 40;
  const clay = surface.clone();
  const depth = new T.MeshDepthMaterial();
  bendMaterial(depth, uniforms);
  const visited = new WeakSet();
  function prepare(mesh) {
    if (!mesh.isMesh) return;
    if (mesh.material === surface) mesh.material = clay;
    if (!visited.has(mesh.material)) {
      bendMaterial(mesh.material, uniforms);
      visited.add(mesh.material);
    }
    if (mesh.castShadow) mesh.customDepthMaterial = depth;
    // The terrain batches span the island. Individual models receive tighter
    // conservative bounds below, so meshes on the skyline never pop into view.
    mesh.frustumCulled = false;
  }
  scene.traverse(prepare);
  scene.updateMatrixWorld(true);
  const bounds = new Map();
  const inverse = new T.Matrix3();
  function refresh(entry) {
    const { mesh, local, world, up } = entry;
    world.copy(local).applyMatrix4(mesh.matrixWorld);
    up.set(0, 1, 0).applyMatrix3(inverse.setFromMatrix4(mesh.matrixWorld).invert());
    entry.scale = up.length();
  }
  function track(root, moving) {
    const entries = [];
    root.updateWorldMatrix(true, true);
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      prepare(mesh);
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const local = mesh.geometry.boundingSphere;
      mesh.boundingSphere = local.clone();
      mesh.frustumCulled = true;
      const entry = { mesh, local, world: new T.Sphere(), up: new T.Vector3(), scale: 1, moving };
      refresh(entry);
      entries.push(entry);
    });
    bounds.set(root, entries);
  }
  function untrack(root) {
    for (const { mesh } of bounds.get(root) || []) {
      // A fixture rebuild disposes its materials. The town's clay is shared with other roots.
      if (mesh.material === clay) mesh.material = surface;
    }
    bounds.delete(root);
  }
  for (const root of placements.values()) track(root, false);
  for (const root of actors) track(root, true);
  function update(target, player, scale, firstPerson) {
    uniforms.radialCurve.value = firstPerson;
    uniforms.curveOrigin.value.set(firstPerson ? player.x : 0, firstPerson ? player.z : 0);
    // Town view keeps the existing skyline; eye level uses a longer, gentler
    // horizon so the next bridge or row of houses stays visible down a street.
    let edge = large ? Math.max(-target.z + 5.2, -player.z + 3) : map.depth / 2 + 2;
    let strength = scale * (large ? 0.024 : 0.028);
    if (firstPerson) {
      edge = 12;
      strength = scale * 0.006;
    }
    uniforms.curveEdge.value = edge;
    uniforms.curveStrength.value = strength;
    const drop = (depth) => strength * Math.max(0, depth) ** 2;
    for (const [root, entries] of bounds) {
      if (entries[0]?.moving) root.updateWorldMatrix(true, true);
      for (const entry of entries) {
        if (entry.moving) refresh(entry);
        const { mesh, local, world, up, scale } = entry;
        const distance = firstPerson
          ? Math.hypot(world.center.x - player.x, world.center.z - player.z)
          : -world.center.z;
        const d = distance - edge;
        const offset = drop(d);
        mesh.boundingSphere.center.copy(local.center).addScaledVector(up, -offset);
        mesh.boundingSphere.radius = local.radius + (drop(d + world.radius) - offset) * scale;
      }
    }
  }
  return { update, track, untrack, dispose: () => depth.dispose() };
}
