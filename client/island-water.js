import * as T from 'three';
import { random } from './geometry.js';
import { sampleBeaches } from './beach.js';
import { featureBounds, MAX_WADING_DEPTH, reachesWater } from '../content/terrain.js';
import { skyPaletteShader } from './daylight.js';
import { createWaterReflection } from './planar-water.js';

// Bake distances to exposed banks only. A river assembled from several records
// then has a single continuous bed, including through a bend or an estuary.
export function bakeWaterField(map, edges) {
  const reach = 4.6;
  const spanX = map.width + 32, spanZ = map.depth + 32;
  const width = Math.min(768, Math.ceil(spanX * 4.5));
  const height = Math.min(768, Math.ceil(spanZ * 4.5));
  const dx = spanX / width, dz = spanZ / height;
  const distances = new Float32Array(width * height).fill(reach * reach);
  for (const { kind, a, b } of edges) {
    if (kind === 'cliff') continue;
    const minX = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach + spanX / 2) / dx));
    const maxX = Math.min(width - 1, Math.ceil((Math.max(a.x, b.x) + reach + spanX / 2) / dx));
    const minZ = Math.max(0, Math.floor((Math.min(a.z, b.z) - reach + spanZ / 2) / dz));
    const maxZ = Math.min(height - 1, Math.ceil((Math.max(a.z, b.z) + reach + spanZ / 2) / dz));
    const tx = b.x - a.x, tz = b.z - a.z, squaredLength = tx * tx + tz * tz;
    if (!squaredLength) continue;
    for (let row = minZ; row <= maxZ; row++) {
      const z = (row + 0.5) * dz - spanZ / 2 - a.z;
      for (let col = minX; col <= maxX; col++) {
        const x = (col + 0.5) * dx - spanX / 2 - a.x;
        const t = T.MathUtils.clamp((x * tx + z * tz) / squaredLength, 0, 1);
        const distance2 = (x - t * tx) ** 2 + (z - t * tz) ** 2;
        const i = row * width + col;
        if (distance2 < distances[i]) distances[i] = distance2;
      }
    }
  }

  const pixels = new Uint8Array(width * height * 4);
  // RG holds the river/ocean mix and the shallow-bank tint. B stores depth
  // for the moving surf, independently of A (the visibility of the seabed).
  for (let row = 0; row < height; row++) {
    const z = (row + 0.5) * dz - spanZ / 2;
    for (let col = 0; col < width; col++) {
      const x = (col + 0.5) * dx - spanX / 2;
      const i = row * width + col;
      const inland = Math.min(map.width / 2 - Math.abs(x), map.depth / 2 - Math.abs(z));
      const ocean = 1 - T.MathUtils.smoothstep(inland, -3.8, 3.2);
      const shelf = 1.85 + 2.45 * ocean + 0.18 * Math.sin(x * 0.69 + z * 0.37);
      pixels[i * 4] = Math.round(255 * ocean);
      pixels[i * 4 + 1] = Math.round(255 * (1 - T.MathUtils.smoothstep(Math.sqrt(distances[i]), 0, shelf)));
      pixels[i * 4 + 2] = pixels[i * 4 + 3] = 255;
    }
  }
  const channels = map.terrain.features.filter((f) => f.kind === 'river').map(featureBounds);
  let hasBeach = false;
  sampleBeaches(map, spanX, spanZ, width, height, (index, elevation, x, z) => {
    hasBeach = true;
    const depth = T.MathUtils.clamp(-elevation / (MAX_WADING_DEPTH * 1.6), 0, 1);
    let toOpenWater = Math.min(map.width / 2 - Math.abs(x), map.depth / 2 - Math.abs(z));
    for (const { x0, x1, z0, z1 } of channels) {
      toOpenWater = Math.min(toOpenWater, Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1)));
    }
    // A legacy shelf can end at an open channel while still shallow. Hide
    // the cut end of its mesh beneath progressively denser water.
    const bed = T.MathUtils.smoothstep(toOpenWater, 0, 1.2);
    const clear = 1 - T.MathUtils.smoothstep(depth, 0, 1);
    const i = index * 4;
    pixels[i + 1] = Math.round(T.MathUtils.lerp(pixels[i + 1], 255 * clear, bed));
    pixels[i + 2] = Math.round(255 * depth);
    pixels[i + 3] = Math.round(255 * (1 - clear * bed));
  });
  const texture = new T.DataTexture(pixels, width, height);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return { texture, spanX, spanZ, hasBeach };
}

function rippleTile() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d'), rng = random(481);
  // R is linear crest brightness.
  ctx.fillStyle = '#ad0000';
  ctx.fillRect(0, 0, 512, 512);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (let i = 0; i < 82; i++) {
    const x = rng() * 512, z = rng() * 512;
    const w = 3 + rng() * 20;
    const shine = i % 8 === 0;
    ctx.strokeStyle = shine ? '#ff0000' : i % 3 === 0 ? '#900000' : '#c20000';
    ctx.lineWidth = shine ? 2.9 : 1.8;
    for (const ox of [-512, 0, 512]) {
      for (const oz of [-512, 0, 512]) {
        ctx.beginPath();
        ctx.moveTo(x + ox - w, z + oz);
        ctx.quadraticCurveTo(x + ox, z + oz + 4, x + ox + w, z + oz - 1);
        ctx.stroke();
      }
    }
  }
  // GB hold the slopes of short crossing wave trains. Vary their phase over
  // the tile so a crest breaks into thin streaks instead of running bank to bank.
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const sine = Float32Array.from({ length: 512 }, (_, i) => Math.sin(i * Math.PI / 256));
  for (let z = 0; z < 512; z++) {
    for (let x = 0; x < 512; x++) {
      const a = sine[(10 * x + 2 * z + 63 * sine[(3 * z + x) & 511]) & 511];
      const b = sine[(2 * x - 14 * z + 48 * sine[(3 * x - z) & 511] + 87) & 511];
      const c = sine[(6 * x + 8 * z + 39 * sine[(x + 2 * z) & 511] + 209) & 511];
      const i = (z * 512 + x) * 4;
      pixels.data[i + 1] = 128 + 125 * (0.65 * a + 0.08 * b + 0.24 * c);
      pixels.data[i + 2] = 128 + 125 * (0.13 * a - 0.58 * b + 0.26 * c);
    }
  }
  ctx.putImageData(pixels, 0, 0);
  const tile = new T.CanvasTexture(canvas);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.anisotropy = 4;
  return tile;
}

// The horizon bends vertices before the GPU interpolates each triangle. Use
// the land grid and its diagonal across beaches so shallow water bends with
// its seabed. The open ocean still needs only the coarse background grid.
export function waterGeometry(map, landXs, landZs, spanX, spanZ) {
  const extent = Math.max(120, map.width * 3, map.depth * 3);
  const coast = map.terrain.features.filter((f) => reachesWater(f, map.terrain)).map(featureBounds);
  const coarse = Array.from({ length: 97 }, (_, i) => (i / 96 - 0.5) * extent);
  function axis(land, lo, hi) {
    const onBeach = (v) => coast.some((r) => v >= r[lo] - 1e-8 && v <= r[hi] + 1e-8);
    return [...coarse.filter((v) => !onBeach(v)), ...land.filter(onBeach)].sort((a, b) => a - b);
  }
  const xs = axis(landXs, 'x0', 'x1'), zs = axis(landZs, 'z0', 'z1');
  const positions = [], normals = [], uvs = [], indices = [];
  for (const [row, z] of zs.entries()) {
    for (const [col, x] of xs.entries()) {
      positions.push(x, 0, z);
      normals.push(0, 1, 0);
      uvs.push(x / spanX + 0.5, z / spanZ + 0.5);
      if (row && col) {
        const se = row * xs.length + col, ne = se - xs.length;
        indices.push(ne - 1, se - 1, se, ne - 1, se, ne);
      }
    }
  }
  const water = new T.BufferGeometry();
  water.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  water.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  water.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  water.setIndex(indices);
  return water;
}

export function addIslandWater(scene, map, edges, xs, zs, waterTime, skyUniforms) {
  const { texture, spanX, spanZ, hasBeach } = bakeWaterField(map, edges);
  const water = waterGeometry(map, xs, zs, spanX, spanZ);
  const tile = rippleTile();
  const material = new T.MeshLambertMaterial({ map: texture, transparent: hasBeach });
  const mesh = new T.Mesh(water, material);
  mesh.position.y = map.terrain.seaLevel + (hasBeach ? 0.002 : 0);
  mesh.userData.omitWaterReflection = true;
  const reflection = createWaterReflection(mesh);
  const waderXZ = { value: new T.Vector2(1e6, 1e6) };
  material.addEventListener('dispose', () => tile.dispose());
  material.onBeforeCompile = (shader) => {
    const { topColor, horizonColor, sunDir, moonDir, night, mask } = skyUniforms;
    Object.assign(shader.uniforms, { topColor, horizonColor, sunDir, moonDir, night, skyMask: mask });
    shader.uniforms.planarMap = reflection.map;
    shader.uniforms.planarInverseScreen = reflection.inverseScreen;
    shader.uniforms.planarValid = reflection.valid;
    shader.uniforms.rippleTile = { value: tile };
    shader.uniforms.waterTime = waterTime;
    shader.uniforms.waderXZ = waderXZ;
    shader.uniforms.northShore = { value: -map.depth / 2 };
    shader.uniforms.riverTint = { value: new T.Color('#60adae') };
    shader.uniforms.oceanTint = { value: new T.Color('#509abb') };
    shader.uniforms.shallowTint = { value: new T.Color('#a5ddc9') };
    shader.uniforms.hazeTint = { value: new T.Color('#c5e5e3') };
    shader.vertexShader = 'varying vec2 waterXZ;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nwaterXZ = position.xz;'
    );
    shader.fragmentShader = `
      ${skyPaletteShader}
      varying vec2 waterXZ;
      uniform sampler2D rippleTile, skyMask;
      #ifdef PLANAR_WATER
        uniform sampler2D planarMap;
        uniform vec2 planarInverseScreen;
        uniform bool planarValid;
      #endif
      uniform float waterTime, northShore;
      uniform vec2 waderXZ;
      uniform vec3 riverTint, oceanTint, shallowTint, hazeTint;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
        vec4 field = texture2D(map, vMapUv);
        vec3 waterTint = mix(mix(riverTint, oceanTint, field.r), shallowTint, field.g);
        diffuseColor.rgb *= mix(waterTint, hazeTint, 0.75 * smoothstep(2., 14., northShore - waterXZ.y));
        diffuseColor.a *= field.a;
        vec2 drift = waterXZ / 9.0 + vec2(0.008, -0.012) * waterTime;
        vec3 swell = texture2D(rippleTile, drift).rgb;
        diffuseColor.rgb *= swell.r * vec3(1.0, 1.18, 1.14);
        vec2 crossUV = drift * 1.4 + vec2(0.37, -0.52) + vec2(-0.015, 0.008) * waterTime;
        vec3 crossSwell = texture2D(rippleTile, crossUV).rgb;
        float crest = smoothstep(0.85, 0.98, crossSwell.r);
        float glint = crest * smoothstep(-0.5, 0.7, sin(crossUV.x * 13.0 + crossUV.y * 9.0 + waterTime));
        diffuseColor.rgb += vec3(0.07, 0.12, 0.13) * glint;
        float crestDepth = 0.08 + 0.035*sin(waterTime*1.8 + waterXZ.x*2.3 + waterXZ.y*1.3);
        float foam = 1.0 - smoothstep(0.0, 0.035, abs(field.b - crestDepth));
        float radius = distance(waterXZ, waderXZ);
        float ring = (1.0-smoothstep(0.12, 0.8, radius)) *
          (1.0-smoothstep(0.02, 0.085, abs(fract(radius*1.8-waterTime*1.6)-0.5)));
        float wash = 0.5*foam + 0.5*ring;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85,0.93,0.86), wash);
        diffuseColor.a = mix(diffuseColor.a, 1.0, wash);`)
      .replace('#include <opaque_fragment>', `
        // vViewPosition and normal already include the town or eye-level bend.
        vec3 eye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
        vec3 viewWorld = transformDirectionByInverseViewMatrix(eye, viewMatrix);
        vec3 waterNormal = transformNormalByInverseViewMatrix(normal, viewMatrix);
        waterNormal.xz += (swell.gb - 0.5) * 0.29 + (crossSwell.gb - 0.5) * 0.14;
        waterNormal = normalize(waterNormal);
        vec3 skyRay = reflect(-viewWorld, waterNormal);
        float twilight = 1.0 - smoothstep(0.0, 0.6, abs(sunDir.y));
        vec3 skyLight = skyGradient(skyRay, isOrthographic ? 0.46 : 0.76, twilight);
        float cloud = texture2D(skyMask, skyMapUV(skyRay), 1.5).r;
        skyLight = mix(skyLight, cloudColor(twilight), cloud * 0.58);
        float sunTrail = smoothstep(0.945, 0.998, dot(skyRay, sunDir)) * smoothstep(-0.04, 0.08, sunDir.y);
        float moonTrail = smoothstep(0.97, 0.999, dot(skyRay, moonDir)) * night;
        skyLight += (sunTrail * vec3(0.72, 0.46, 0.2) + moonTrail * vec3(0.34, 0.48, 0.76))
          * (0.36 + 0.64 * crest) * (1.0 - cloud);
        float grazing = 1.0 - clamp(dot(viewWorld, waterNormal), 0.0, 1.0);
        float openWater = (1.0 - 0.58 * field.g) * mix(0.72, 1.0, field.r) * field.a;
        float reflectance = (0.055 + 0.52 * grazing * grazing) * openWater * (1.0 - wash);
        outgoingLight = mix(outgoingLight, skyLight, reflectance);
        #ifdef PLANAR_WATER
          vec2 mirrorUv = gl_FragCoord.xy * planarInverseScreen;
          mirrorUv.x = 1.0 - mirrorUv.x;
          vec2 wave = (swell.gb - 0.5) + 0.45 * (crossSwell.gb - 0.5);
          vec2 distortion = wave * vec2(0.006, 0.010) * (0.5 + 0.5 * grazing);
          vec2 sampleUv = mirrorUv + distortion;
          vec2 edge = min(sampleUv, 1.0 - sampleUv);
          float onScreen = planarValid ? smoothstep(0.0, 0.012, min(edge.x, edge.y)) : 0.0;
          vec4 bank = texture2D(planarMap, sampleUv);
          float gloss = (0.31 + 0.62 * grazing * grazing) * openWater * (1.0 - wash) * onScreen;
          // Transparent black in the mirror leaves the regular sky response in open water.
          // Filtered silhouette pixels already contain alpha-weighted linear colour.
          outgoingLight = outgoingLight * (1.0 - gloss * bank.a) + gloss * bank.rgb;
        #endif
        #include <opaque_fragment>`);
  };
  mesh.renderOrder = -1;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (hasBeach) {
    // At eye level a ray through translucent shallows can look beyond the
    // last sand triangle. Give it a submerged floor instead of exposing sky.
    const floor = new T.Mesh(water, new T.MeshLambertMaterial({ color: '#769d98' }));
    floor.name = 'Submerged ocean floor';
    floor.userData.omitWaterReflection = true;
    // At a grazing angle the visible sand is farther away than the surface
    // point. Keep the backup below even the deepest authored part of the shelf.
    const lowestRise = map.terrain.features.reduce((low, feature) => Math.min(low, feature.rise ?? 0), 0);
    floor.position.y = Math.min(map.terrain.seaLevel - MAX_WADING_DEPTH * 2, map.terrain.baseHeight + lowestRise - 0.1);
    scene.add(floor);
  }
  return {
    updateWader: (wader) => waderXZ.value.set(wader?.x ?? 1e6, wader?.z ?? 1e6),
    setPlanarReflections: reflection.enable,
    reflectionPasses: reflection.passes,
  };
}
