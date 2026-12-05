import * as T from 'three';
import { surfaceAt } from '../content/terrain.js';
import { random, surface } from './geometry.js';

const { lerp, smoothstep } = T.MathUtils;

// Estuaries gradually take on the wide beach profile of the open coast.
export function coastWeight(map, p) {
  const inland = Math.min(map.width / 2 - Math.abs(p.u), map.depth / 2 - Math.abs(p.v));
  return 1 - smoothstep(inland, 0, 2.6);
}

function weathering(p) {
  return 0.55 * Math.sin(p.x * 0.88 + p.z * 0.63) + 0.45 * Math.sin(p.z * 1.53 - p.x * 1.12);
}

// Shared with the reed and stone placement at the foot of a bank.
export function bankFootDistance(p, map) {
  const width = lerp(0.42, 1.13, coastWeight(map, p)) * (1 + 0.21 * weathering(p));
  // A bank cut into a descending beach pinches out at the waterline.
  // A full-width lip here would hang over the adjoining submerged sand.
  return Math.min(width, (p.bankWidth ?? Infinity) * 0.67, (p.y - p.lower) * 1.5);
}

const seaFoam = new T.Color('#fff9df');
const exposure = [0, 0, 0, 0.25, 0.94, 1, 0.9, 0.6, 0.16];
const colors = (list) => list.map((hex) => new T.Color(hex));
const cliffColors = colors([
  '#a2c380', '#98b873', '#76945f', '#9d805d', '#b4a183', '#c1ad90', '#9a9386', '#aba18b', '#969680',
]);
const riverColors = colors([
  '#a7bd81', '#a1b77b', '#8b9e6d', '#a58e65', '#b8a27a', '#bcab87', '#afa586', '#b6b599', '#9eac95',
]);
const beachColors = colors([
  '#edd4a1', '#e7cd98', '#e8cb98', '#e2c591', '#e7cb99', '#efdaa8', '#e8d3a1', '#d1bd90', '#bbb99a',
]);

function crossSection(p, coast, wet, foot) {
  const drop = Math.max(0, p.y - p.lower);
  const grain = weathering(p);
  const fold = Math.sin(p.x * 0.49 - p.z * 0.54 + grain * 0.57);
  const lip = Math.min(drop * 0.21, 0.18 + grain * 0.045);
  const knee = drop * (0.48 + fold * 0.09);
  const ledge = wet
    ? drop * (0.70 + fold * 0.07 + grain * 0.035)
    : Math.min(drop * 0.81, knee + (drop - knee) * (0.42 + grain * 0.19));
  // The lip curls back over the first rock face. Each successive shelf ends
  // at a different height along the contour, exposing slivers of sediment.
  const depths = [0, lip * 0.30, lip * 0.83, lip * 1.23, knee, ledge, ledge + drop * 0.055, drop * 0.88, drop];
  const spur = smoothstep(grain + fold * 0.35, -0.70, 0.85);
  const dry = [0, 0.053, 0.073, 0.022, 0.03 + 0.11 * spur, 0.08 + 0.18 * spur, 0.04 + 0.03 * spur, 0.06 + 0.2 * spur, 0];
  const relief = Math.min(1, drop / 0.65, (p.bankWidth ?? Infinity) / (0.08 + 0.18 * spur));
  const stream = [0, 0.066, 0.093, 0.07, 0.31, 0.52, 0.50, 0.77, 1];
  const beach = [0, 0.087, 0.14, 0.19, 0.40, 0.61, 0.67, 0.79, 1];
  return depths.map((d, i) => {
    const out = wet ? lerp(stream[i], beach[i], coast) * foot : dry[i] * relief;
    return [p.x + p.nx * out, p.y - d, p.z + p.nz * out];
  });
}

function makeBatch() {
  return { positions: [], colors: [], uvs: [], indices: [] };
}

function connect(batch, a, b, rows) {
  for (let i = 0; i < rows - 1; i++) {
    batch.indices.push(a + i, a + i + 1, b + i + 1, a + i, b + i + 1, b + i);
  }
}

function addMesh(scene, batch, material, name, shadow) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(batch.positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(batch.colors, 3));
  if (batch.uvs.length) geometry.setAttribute('uv', new T.Float32BufferAttribute(batch.uvs, 2));
  geometry.setIndex(batch.indices);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// Broken bedding at the foot of a bluff forms groups of interlocking plates.
// Each plate is embedded in the existing face and cut back to a shallow bevel.
const stoneBeds = colors(['#a2968e', '#b09b8a', '#9f9e90', '#aeaa96', '#a69281']);
function rockPlate(batch, point, tangent, normal, halfWidth, height, nose, color, rng) {
  const outline = [[-1, .22], [-.80, -.13], [.43, -.16], [.92, .06], [1, .49], [.60, .87], [-.42, 1], [-.88, .72]];
  const rake = (rng() - .5) * .32;
  const skew = (rng() - .5) * .32;
  const outer = [], front = [];
  const make = (t, y, d) => [
    point.x + tangent.x * t + normal.x * d, point.y + y, point.z + tangent.z * t + normal.z * d,
  ];
  for (const [along, rise] of outline) {
    const span = halfWidth * (along + (rng() - .5) * .13);
    const high = (rise + along * rake + (rng() - .5) * .08) * height;
    outer.push(make(span, high, -.06));
    front.push(make(span * (.65 + .16 * rng()), high * .65 + height * .10, nose * (.67 + .14 * rise + skew * along)));
  }
  function facet(points, light) {
    const i = batch.positions.length / 3;
    for (const p of points) {
      batch.positions.push(...p);
      batch.colors.push(color.r * light, color.g * light, color.b * light);
    }
    for (let k = 2; k < points.length; k++) batch.indices.push(i, i + k - 1, i + k);
  }
  for (let i = 0; i < outline.length; i++) {
    const next = (i + 1) % outline.length;
    facet([outer[i], outer[next], front[next], front[i]], .89 + .17 * rng());
  }
  // A shallow off-centre ridge breaks the front plane into broad facets.
  const along = (rng() - .5) * halfWidth * .36;
  const crest = [point.x + tangent.x * along + normal.x * nose,
    point.y + height * (.30 + .17 * rng()), point.z + tangent.z * along + normal.z * nose];
  for (let i = 0; i < front.length; i += 2) {
    facet([front[i], front[i + 1], front[(i + 2) % front.length], crest], .97 + .08 * rng());
  }
}

function addCliffOutcrops(scene, map, edges) {
  const batch = makeBatch();
  const pitch = Math.max(1.65, Math.max(map.width, map.depth) / 128);
  for (const { a, b, kind } of edges) {
    if (kind !== 'cliff') continue;
    const acrossX = a.u !== b.u;
    const start = acrossX ? a.u : a.v, end = acrossX ? b.u : b.v;
    const fixed = acrossX ? a.v : a.u;
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length < 1e-8) continue;
    const tangent = { x: dx / length, z: dz / length };
    const normal = { x: -tangent.z, z: tangent.x };
    // Sample by world distance so added grid cuts never bunch up the stones.
    for (let i = Math.floor(Math.min(start, end) / pitch); i <= Math.floor(Math.max(start, end) / pitch); i++) {
      const rng = random(Math.imul(Math.round(fixed * 1000), 179) ^ Math.imul(i, 997081) ^ (acrossX ? 7029 : 61));
      const t = ((i + .15 + .7 * rng()) * pitch - start) / (end - start);
      if (t < 0 || t >= 1 || rng() < .24) continue;
      const x = lerp(a.x, b.x, t), z = lerp(a.z, b.z, t);
      const lower = lerp(a.lower, b.lower, t), drop = lerp(a.y, b.y, t) - lower;
      if (drop < .65) continue;
      const width = .56 + rng() * .57;
      // Avoid stepped junctions, wet corners and authored ramp entrances.
      const land = (along, out) => surfaceAt(map, x + tangent.x * along + normal.x * out, z + tangent.z * along + normal.z * out);
      const exposed = [-width, 0, width].every((s) => {
        const toe = land(s, .36);
        return ['land', 'height'].includes(toe.kind) && Math.abs(toe.height - lower) < .04 && land(s, -.31).height > lower + .55;
      });
      if (!exposed) continue;
      const h = Math.min(1.18, drop * (.21 + .24 * rng()));
      const color = stoneBeds[Math.floor(stoneBeds.length * rng())];
      rockPlate(batch, { x, y: lower, z }, tangent, normal, width, h, .26 + rng() * .06, color, rng);
      if (rng() < .43) {
        // A smaller overlapping slab makes a step on one side of the bed.
        const step = width * (rng() < .5 ? .38 : -.38);
        const p = { x: x + tangent.x * step, y: lower + h * .44, z: z + tangent.z * step };
        rockPlate(batch, p, tangent, normal, width * .77, h * .78, .22, stoneBeds[Math.floor(rng() * stoneBeds.length)], rng);
      }
    }
  }
  if (batch.indices.length) addMesh(scene, batch, surface, 'Exposed bedrock', true);
}

function bluffMaterial() {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 stoneUV; varying float exposure;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       stoneUV = vec2(position.x + position.z, position.y);
       exposure = uv.x;`,
    );
    shader.fragmentShader = `
      varying vec2 stoneUV;
      varying float exposure;
      vec2 rockSeed(vec2 cell) {
        vec3 h = fract(vec3(cell.xyx) * vec3(.1031, .11369, .13787));
        h += dot(h, h.yzx + 19.19);
        return fract((h.xx + h.yz) * h.zy);
      }
      // Squashed mineral grains, with hairline cracks on occasional beds.
      float rockTint(vec2 st) {
        float fold = .22*sin(st.x*1.46) + .19*sin(st.x*.61 + st.y*.91);
        vec2 p = vec2(st.x*1.35 + .42*st.y, 3.4*st.y + fold);
        vec2 cell = floor(p), uv = fract(p);
        float nearest = 8., second = 8., fleck = 0.;
        for (int y = -1; y <= 1; ++y) {
          for (int x = -1; x <= 1; ++x) {
            vec2 tile = vec2(float(x),float(y));
            vec2 seed = rockSeed(cell+tile);
            vec2 delta = tile + .12 + .76*seed - uv;
            float dist = dot(delta,delta);
            if (dist < nearest) {
              second = nearest;
              nearest = dist;
              fleck = seed.x;
            } else {
              second = min(second,dist);
            }
          }
        }
        float cut = 1. - smoothstep(.018,.08,second-nearest);
        float worn = smoothstep(-.65,.52,sin(st.x*1.08 + fold + st.y*2.));
        float resolution = 1. - smoothstep(.14,.50,max(fwidth(p.x), fwidth(p.y)));
        return 1. + resolution * ((fleck-.5)*.18 - .13*cut*worn);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb *= mix(1., rockTint(stoneUV), exposure);`);
  };
  return material;
}

function washMaterial(waterTime) {
  const material = new T.MeshLambertMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide,
  });
  material.forceSinglePass = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterTime = waterTime;
    shader.vertexShader = 'varying vec2 washXZ; varying vec2 washUV;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n washXZ = position.xz; washUV = uv;',
    );
    shader.fragmentShader = 'varying vec2 washXZ; varying vec2 washUV; uniform float waterTime;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float u = washXZ.x*.94 + washXZ.y*.71;
         float riffle = sin(washXZ.y*2.1 - washXZ.x*1.72 + waterTime*.37);
         float tide = .49 + .15*sin(u*1.17 - waterTime*1.04) + .05*riffle;
         float wash = 1. - smoothstep(.02,.18,abs(washUV.y-tide));
         float gaps = smoothstep(-.85,.55,sin(u*2.22 + waterTime*.25) + .72*riffle);
         float lace = wash * gaps * mix(.42,.84,washUV.x);
         diffuseColor.a *= lace + .11*(1.-smoothstep(.0,.88,washUV.y));`,
      );
  };
  return material;
}

export function addTerrainFaces(scene, map, edges, waterTime) {
  const faces = makeBatch(), wash = makeBatch(), columns = new Map();
  const tint = new T.Color();
  // Share columns between adjacent segments, including at river mouths. The
  // averaged lighting then wraps continuously around an entire promontory.
  function column(p, wet) {
    const key = [p.x, p.y, p.z, p.lower, p.nx, p.nz, wet].join('/');
    if (columns.has(key)) return columns.get(key);
    const coast = wet ? coastWeight(map, p) : 0;
    const foot = wet ? bankFootDistance(p, map) : 0;
    const section = crossSection(p, coast, wet, foot);
    const faceStart = faces.positions.length / 3;
    const washStart = wash.positions.length / 3;
    const grain = weathering(p);
    for (let i = 0; i < section.length; i++) {
      const stone = exposure[i] * (wet ? 0.52 * (1 - coast) : 1);
      faces.positions.push(...section[i]);
      tint.copy(wet ? riverColors[i] : cliffColors[i]).lerp(beachColors[i], coast);
      if (!wet && i >= 5) {
        const ore = .5 + .5 * Math.sin(p.u * .64 + p.v * .80 + .75 * grain);
        tint.lerp(stoneBeds[2], ore * .44);
      }
      tint.multiplyScalar(1 + stone * 0.095 * grain);
      faces.colors.push(tint.r, tint.g, tint.b);
      faces.uvs.push(stone, 0);
    }
    if (wet) {
      // Continue under the water plane to cover subpixel gaps at grazing angles.
      const last = section.at(-1);
      faces.positions.push(last[0], last[1] - 0.09, last[2]);
      faces.colors.push(tint.r, tint.g, tint.b);
      faces.uvs.push(0, 0);
      const width = Math.min(lerp(0.22, 0.62, coast), (p.bankWidth ?? Infinity) * 0.30, foot * 0.70);
      tint.set('#d6eee0').lerp(seaFoam, coast);
      for (const across of [0, 1]) {
        const distance = foot + width * across;
        wash.positions.push(p.x + p.nx * distance, map.terrain.seaLevel + 0.015, p.z + p.nz * distance);
        wash.colors.push(tint.r, tint.g, tint.b);
        wash.uvs.push(coast, across);
      }
    }
    const indices = { face: faceStart, wash: washStart };
    columns.set(key, indices);
    return indices;
  }

  for (const { a, b, kind } of edges) {
    const wet = kind !== 'cliff';
    const start = column(a, wet), end = column(b, wet);
    connect(faces, start.face, end.face, wet ? 10 : 9);
    if (wet) connect(wash, start.wash, end.wash, 2);
  }
  if (faces.indices.length) addMesh(scene, faces, bluffMaterial(), 'Turf, rock and sand banks', true);
  if (wash.indices.length) addMesh(scene, wash, washMaterial(waterTime), 'Bank wash', false);
  addCliffOutcrops(scene, map, edges);
}
