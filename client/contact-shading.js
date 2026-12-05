import * as T from 'three';
import { containsFeature, elevationAboveBase, isOpenWater, surfaceAt } from '../content/terrain.js';
import { furniture } from '../content/town-kit.js';

// The shell geometry has a raised rug in the cottage and a timber quay on Shell Cay.
// Outdoor contacts use the live terrain, which also includes player-built crossings.
function supportAt(world, location, x, z) {
  if (location !== 'outdoors') {
    const rug = location.startsWith('room:') && Math.abs(x) <= 1.7 && Math.abs(z + 0.1) <= 1.375;
    const quay = location === 'shell-cay' && Math.abs(x) <= 0.9 && z >= 2.4375 && z <= 5.0625;
    return { height: rug ? 0.05 : quay ? 0.09 : 0, dx: 0, dz: 0 };
  }
  const { map } = world;
  const { kind, height, featureId } = surfaceAt(map, x, z);
  if (isOpenWater(kind) || kind === 'shallows') return null;
  const edit = featureId && world.town?.state.changes.find((f) => f.id === featureId);
  if (kind === 'bridge') return { height: height + (edit ? 0.087 : 0.015), dx: 0, dz: 0 };
  if (edit) return { height: height + 0.052, dx: 0, dz: 0 };
  // A road can cover an incline. Use the resolved relief, including the high side of overlaps.
  const slope = (kind === 'road' || kind === 'slope') && map.terrain.features.find((f) =>
    f.kind === 'slope' && containsFeature(f, x, z) &&
    Math.abs(map.terrain.baseHeight + elevationAboveBase(f, x, z) - height) < 1e-5);
  if (!slope) return { height, dx: 0, dz: 0 };
  const rise = Math.abs(slope.rise);
  const dx = slope.uphill === 'east' ? rise / slope.width : slope.uphill === 'west' ? -rise / slope.width : 0;
  const dz = slope.uphill === 'south' ? rise / slope.depth : slope.uphill === 'north' ? -rise / slope.depth : 0;
  return { height, dx, dz };
}

export function createContactShading(scene, world, player, residents) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: { opacity: { value: 0 }, flatFloor: { value: false } },
    vertexShader: `
      uniform bool flatFloor;
      attribute float strength;
      varying vec2 patchUv;
      varying float contact;
      void main() {
        patchUv = uv * 2.0 - 1.0;
        contact = strength;
        #include <begin_vertex>
        #include <project_vertex>
        if (flatFloor) gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float opacity;
      varying vec2 patchUv;
      varying float contact;
      void main() {
        float falloff = max(0.0, 1.0 - dot(patchUv, patchUv));
        gl_FragColor = vec4(0.0, 0.0, 0.0, opacity * contact * falloff * falloff);
      }`,
  });
  const matrix = new T.Matrix4(), side = new T.Vector3(), forward = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function makeBatch(capacity) {
    const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const strength = new T.InstancedBufferAttribute(new Float32Array(capacity), 1);
    plane.setAttribute('strength', strength.setUsage(T.DynamicDrawUsage));
    const mesh = new T.InstancedMesh(plane, material, capacity);
    mesh.name = 'Movable contact shading';
    mesh.frustumCulled = false;
    mesh.userData.managesLocations = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  let batch = makeBatch(Math.max(8, residents.length + 1));
  let room, revision, furnitureCount = 0, furnishings = [];
  function append(x, z, angle, width, depth, feetY) {
    const floor = supportAt(world, room, x, z);
    if (!floor) return;
    const strength = feetY === undefined ? 1 : 1 - T.MathUtils.smoothstep(feetY - floor.height, 0.035, 0.45);
    if (strength <= 0) return;
    const c = Math.cos(angle), s = Math.sin(angle);
    side.set(width * c, width * (c * floor.dx - s * floor.dz), -width * s);
    forward.set(depth * s, depth * (s * floor.dx + c * floor.dz), depth * c);
    matrix.makeBasis(side, up, forward).setPosition(x, floor.height + 0.007, z);
    batch.setMatrixAt(batch.count, matrix);
    batch.geometry.attributes.strength.setX(batch.count, strength);
    batch.count++;
  }
  function actor(state, model) {
    if (!model.visible || (state.location || 'outdoors') !== room) return;
    if (world.living?.account(state)?.swimming || world.town?.appearance(state).seat) return;
    const { x, y, z } = model.position; // Includes the animated vault or climb, before horizon deformation.
    append(x, z, model.rotation.y, 0.84, 0.64, y + (model.userData.body?.position.y || 0));
  }
  return (shadows) => {
    const location = world.player.location || 'outdoors';
    const changed = room !== location || revision !== world.town?.revision;
    if (changed) {
      room = location;
      revision = world.town?.revision;
      furnishings = (world.town?.state.objects || []).filter(
        (f) => f.location === room && Object.hasOwn(furniture, f.kind),
      );
    }
    const capacity = furnishings.length + residents.length + 1;
    const grow = capacity > batch.instanceMatrix.count;
    if (grow) {
      scene.remove(batch);
      batch.dispose();
      batch.geometry.dispose();
      batch = makeBatch(Math.max(capacity, batch.instanceMatrix.count * 2));
    }
    if (grow || changed) {
      batch.count = 0;
      for (const f of furnishings)
        append(f.x, f.z, T.MathUtils.degToRad(f.rotation), f.width + 0.22, f.depth + 0.22);
      furnitureCount = batch.count;
    }
    batch.count = furnitureCount;
    actor(world.player, player);
    for (const { state, model } of residents) actor(state, model);
    batch.visible = batch.count > 0;
    const first = grow || changed ? 0 : furnitureCount;
    if (batch.count > first) {
      for (const attribute of [batch.instanceMatrix, batch.geometry.attributes.strength]) {
        // The renderer clears this range after an upload. Keep an undrawn furniture prefix
        // dirty when only actors move again before the next render.
        const start = Math.min(first * attribute.itemSize, attribute.updateRanges[0]?.start ?? Infinity);
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(start, batch.count * attribute.itemSize - start);
        attribute.needsUpdate = true;
      }
    }
    material.uniforms.opacity.value = shadows ? 0.20 : 0.31;
    material.uniforms.flatFloor.value = room !== 'outdoors';
  };
}
