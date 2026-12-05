import * as T from 'three';
import { LightProbeGridWebGL } from 'three/addons/lighting/LightProbeGridWebGL.js';

// Bake diffuse transport on a half-metre patch model of the permanent room shell.
// Each patch samples its nearest inward-facing box surface (boards, panels, rug or glass).
// The drawn window glass and doorway mark the two daylight apertures in the proxy.
function shellPatches(width, draw) {
  const boxes = [];
  draw({
    box(center, size, colour) { boxes.push({ center, size, colour: new T.Color(colour).toArray() }); },
    aperture(source) { boxes[boxes.length - 1].source = source; },
    ball() {}, // The door knob is smaller than a patch.
  });
  const bounds = [[-width / 2, width / 2], [0, 3], [-4, 4]];
  const patches = [];
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3;
    for (const side of [0, 1]) {
      const plane = bounds[axis][side], sign = side ? -1 : 1;
      const layer = boxes.filter((b) => Math.abs(b.center[axis] - plane) < 0.36);
      const normal = new T.Vector3().setComponent(axis, sign);
      for (let x = bounds[u][0] + 0.25; x < bounds[u][1]; x += 0.5) {
        for (let y = bounds[v][0] + 0.25; y < bounds[v][1]; y += 0.5) {
          let hit, nearest = -Infinity;
          for (const box of layer) {
            if (Math.abs(x - box.center[u]) > box.size[u] / 2 || Math.abs(y - box.center[v]) > box.size[v] / 2) continue;
            const inward = sign * box.center[axis] + box.size[axis] / 2;
            if (inward > nearest) { hit = box; nearest = inward; }
          }
          if (!hit) continue;
          const position = new T.Vector3().setComponent(axis, sign * nearest).setComponent(u, x).setComponent(v, y);
          patches.push({ position, normal, colour: hit.colour, source: hit.source, window: 0, door: 0 });
        }
      }
    }
  }
  return { patches, windows: boxes.filter((b) => b.source === 'window') };
}

const patchArea = 0.25;
const direction = new T.Vector3();
// The finite patch area bounds the solid angle as a probe approaches a surface.
function solidAngle(point, patch) {
  direction.subVectors(patch.position, point);
  const d2 = direction.lengthSq();
  direction.multiplyScalar(1 / Math.sqrt(Math.max(1e-8, d2)));
  return patchArea * Math.max(0, -direction.dot(patch.normal)) / (d2 + patchArea / Math.PI);
}

export function bakeCottageGrid(width, draw) {
  const { patches, windows } = shellPatches(width, draw);
  const apertures = patches.filter((p) => p.source);
  for (const p of patches) {
    if (p.source) {
      p[p.source] = 1;
      continue;
    }
    // Integrate illuminance from the openings. The Lambertian surface returns
    // one colour-filtered bounce to the probe. Furniture and residents are receivers.
    for (const opening of apertures) {
      const omega = solidAngle(p.position, opening);
      p[opening.source] += omega * Math.max(0, p.normal.dot(direction)) / Math.PI;
    }
  }
  // Padding keeps walls/floor inside the renderer's normal-offset lookup bounds.
  const nx = width / 2 + 1, ny = 3, nz = 5;
  const grid = new LightProbeGridWebGL(width + 2, 5, 10, nx, ny, nz);
  grid.position.y = 1.5;
  grid.updateBoundingBox();
  const sliceSize = nx * ny * 4, slabSize = (nz + 2) * sliceSize;
  const windowSH = new Float32Array(7 * slabSize), doorSH = new Float32Array(windowSH.length);
  const point = new T.Vector3(), basis = [];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    grid.getProbePosition(x, y, z, point);
    point.x = T.MathUtils.clamp(point.x, -width / 2 + 0.2, width / 2 - 0.2);
    point.y = T.MathUtils.clamp(point.y, 0.18, 2.82);
    point.z = T.MathUtils.clamp(point.z, -3.78, 3.78);
    const cell = (z + 1) * sliceSize + (y * nx + x) * 4;
    for (const p of patches) {
      const omega = solidAngle(point, p);
      if (!omega) continue;
      T.SphericalHarmonics3.getBasisAt(direction, basis);
      for (let k = 0; k < 27; k++) {
        const index = cell + (k >> 2) * slabSize + (k % 4);
        const albedo = p.source ? 1 : p.colour[k % 3];
        const weight = omega * basis[Math.floor(k / 3)] * albedo;
        windowSH[index] += p.window * weight;
        doorSH[index] += p.door * weight;
      }
    }
  }
  for (const coefficients of [windowSH, doorSH]) for (let slab = 0; slab < 7; slab++) {
    const offset = slab * slabSize;
    coefficients.copyWithin(offset, offset + sliceSize, offset + 2 * sliceSize);
    coefficients.copyWithin(offset + (nz + 1) * sliceSize, offset + nz * sliceSize, offset + (nz + 1) * sliceSize);
  }
  const data = new Uint16Array(windowSH.length);
  const texture = new T.Data3DTexture(data, nx, ny, 7 * (nz + 2));
  texture.type = T.HalfFloatType;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  grid.texture = texture;
  const previous = [NaN, NaN, NaN, NaN, NaN, NaN];
  function light(window, door) {
    const tones = [window.r, window.g, window.b, door.r, door.g, door.b];
    if (tones.every((v, i) => Math.abs(v - previous[i]) < 0.008)) return;
    for (let slab = 0; slab < 7; slab++) {
      const end = (slab + 1) * slabSize;
      for (let i = slab * slabSize; i < end; i++) {
        const channel = (slab * 4 + i % 4) % 3;
        data[i] = T.DataUtils.toHalfFloat(windowSH[i] * tones[channel] + doorSH[i] * tones[channel + 3]);
      }
    }
    tones.forEach((v, i) => { previous[i] = v; });
    texture.needsUpdate = true;
  }
  // The probe apertures also supply the scene's two luminous panes. Their front faces
  // sit just in front of the painted glass and behind the original projecting mullions.
  const vertices = [], indices = [];
  for (const { center: [x, y, z], size: [w, h, d] } of windows) {
    const front = z + d / 2 + 0.002, i = vertices.length / 3;
    vertices.push(x-w/2, y-h/2, front, x+w/2, y-h/2, front, x+w/2, y+h/2, front, x-w/2, y+h/2, front);
    indices.push(i, i+1, i+2, i, i+2, i+3);
  }
  const paneGeometry = new T.BufferGeometry();
  paneGeometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  paneGeometry.setIndex(indices);
  const panes = new T.Mesh(paneGeometry, new T.MeshBasicMaterial());
  panes.userData.omitAmbientOcclusion = true;
  function dispose() {
    grid.removeFromParent();
    panes.removeFromParent();
    paneGeometry.dispose();
    panes.material.dispose();
    texture.dispose();
    grid.dispose();
  }
  return { grid, panes, light, dispose };
}

export function createCottageBounce(scene) {
  const outdoor = scene.children.find((o) => o.isHemisphereLight);
  const roomFill = new T.HemisphereLight();
  const window = new T.Color(), door = new T.Color();
  let baked, bakeKey;
  function dispose() {
    if (baked) {
      baked.dispose();
      baked = undefined;
      roomFill.removeFromParent();
      outdoor.visible = true;
    }
  }
  function update(room, draw) {
    if (!room) { dispose(); return; }
    const width = room.expanded ? 12 : 8, key = width + '/' + room.finish;
    if (!baked || key !== bakeKey) {
      dispose();
      baked = bakeCottageGrid(width, (builder) => draw(builder, room));
      bakeKey = key;
      scene.add(baked.grid, baked.panes, roomFill);
      outdoor.visible = false;
    }
    // Replace the broad outdoor fill with a small indoor baseline and the two
    // transported daylight contributions. The ordinary sun and local lamps remain live.
    roomFill.color.copy(outdoor.color);
    roomFill.groundColor.copy(outdoor.groundColor);
    roomFill.intensity = outdoor.intensity * 0.38;
    window.copy(scene.fog.color).lerp(outdoor.color, 0.35).multiplyScalar(outdoor.intensity * 3.7);
    door.copy(outdoor.color).multiplyScalar(outdoor.intensity * 2.65);
    baked.panes.material.color.copy(window).multiplyScalar(0.14);
    baked.light(window, door);
  }
  return { update, dispose };
}
