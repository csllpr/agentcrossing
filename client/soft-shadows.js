import * as T from 'three';

// The renderer owns the raw shadow texture and rebuilds it on a shadow map type change.
// This opt-in is local to Play, including when an inspector renders a shared Clay material.
const sunFilters = new WeakMap();
export function setSoftShadows(enabled, renderer, sun) {
  if (enabled === sunFilters.has(renderer)) return;
  if (enabled) {
    const { left, right, top, bottom, near, far } = sun.shadow.camera;
    sunFilters.set(renderer, {
      value: new T.Vector3(1 / (right - left), 1 / (top - bottom), far - near),
    });
    renderer.shadowMap.type = T.BasicShadowMap;
  } else {
    sunFilters.delete(renderer);
    renderer.shadowMap.type = T.PCFShadowMap;
  }
}

// A fixed Vogel disk keeps sampling stable when the camera or a reflection moves.
// The centre sample also catches a narrow blocker directly under a leg or post.
function disk(count) {
  const points = ['vec2(0.0)'];
  for (let i = 1; i < count; i++) {
    const r = Math.sqrt(i / (count - 1)), a = i * 2.3999632297;
    points.push('vec2(' + (r * Math.cos(a)).toFixed(6) + ', ' + (r * Math.sin(a)).toFixed(6) + ')');
  }
  return 'vec2[' + count + '](' + points.join(', ') + ')';
}

const pcss = `
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_BASIC) && NUM_DIR_LIGHT_SHADOWS > 0
  uniform vec3 sunShadowMetric; // inverse orthographic width/height, light depth range in metres
  const vec2 blockerDisk[12] = ${disk(12)};
  const vec2 filterDisk[25] = ${disk(25)};

  float sunDepth(sampler2D depths, vec2 uv) {
    float z = texture2D(depths, uv).r;
    #ifdef USE_REVERSED_DEPTH_BUFFER
      return 1.0 - z;
    #else
      return z;
    #endif
  }

  // Raw depth is nearest filtered. Interpolate the four visibility comparisons
  // so moving across a texel changes coverage continuously, including at contact.
  float sunCoverage(sampler2D depths, vec2 mapSize, vec3 receiver, vec2 slope, vec2 uv) {
    vec2 pixel = uv * mapSize - 0.5;
    vec2 texel = 1.0 / mapSize;
    vec2 base = (floor(pixel) + 0.5) * texel;
    float z = receiver.z + dot(slope, base - receiver.xy);
    vec2 dz = slope * texel;
    vec4 lit = step(z + vec4(0.0, dz.x, dz.y, dz.x + dz.y), vec4(
      sunDepth(depths, base), sunDepth(depths, base + vec2(texel.x, 0.0)),
      sunDepth(depths, base + vec2(0.0, texel.y)), sunDepth(depths, base + texel)
    ));
    vec2 f = fract(pixel);
    return mix(mix(lit.x, lit.y, f.x), mix(lit.z, lit.w, f.x), f.y);
  }

  float filteredSunShadow(sampler2D depths, vec2 mapSize, float intensity, float bias, float radius, vec4 coord) {
    vec3 receiver = coord.xyz / coord.w;
    #ifdef USE_REVERSED_DEPTH_BUFFER
      receiver.z = 1.0 - receiver.z;
    #endif

    // Compare each tap against the receiver plane at that tap. A sloping path must
    // not become its own blocker as the disk expands across the shadow map.
    vec3 dx = dFdx(receiver), dy = dFdy(receiver);
    if (any(lessThan(receiver, vec3(0.0))) || any(greaterThan(receiver, vec3(1.0)))) return 1.0;
    receiver.z += bias;
    float det = dx.x * dy.y - dy.x * dx.y;
    vec2 slope = abs(det) > 1e-10 ? vec2(dx.z * dy.y - dy.z * dx.y, dx.x * dy.z - dy.x * dx.z) / det : vec2(0.0);
    slope = clamp(slope, -8.0, 8.0);

    vec2 searchRadius = 0.48 * sunShadowMetric.xy;
    float blockers = 0.0, totalGap = 0.0;
    for (int i = 0; i < 12; i++) {
      vec2 uv = receiver.xy + blockerDisk[i] * searchRadius;
      vec2 center = (floor(uv * mapSize) + 0.5) / mapSize;
      float gap = receiver.z + dot(slope, center - receiver.xy) - sunDepth(depths, center);
      if (gap > 0.0) { totalGap += gap; blockers += 1.0; }
    }
    // A directional area light gives a penumbra proportional to the blocker
    // separation along its rays. Use an art-directed apparent radius of six degrees.
    float penumbra = min(0.48, 0.105 * sunShadowMetric.z * totalGap / max(1.0, blockers));
    vec2 footprint = penumbra * sunShadowMetric.xy;
    float radiusInTexels = max(footprint.x * mapSize.x, footprint.y * mapSize.y);

    // At grazing incidence a single shadow texel stretches across a wall.
    // Average along the receiver's constant-depth tangent to smooth the raster
    // staircase without spreading it further down the wall.
    vec2 gradient = slope / mapSize;
    vec2 tangent = vec2(-gradient.y, gradient.x) / max(length(gradient), 1e-12);
    float incline = length(slope * sunShadowMetric.z * sunShadowMetric.xy);
    float grazingRadius = 2.3 * smoothstep(0.9, 2.2, incline);
    vec2 spread = tangent / mapSize * max(0.0, grazingRadius - radiusInTexels);
    // A narrow caster may lie between the blocker-search taps. Even if the
    // search misses it, resolve the contact edge in the four adjacent texels.
    if (radiusInTexels < 0.25) {
      float lit = sunCoverage(depths, mapSize, receiver, slope, receiver.xy);
      if (grazingRadius > 0.25) {
        lit = 0.26 * lit + 0.22 * (
          sunCoverage(depths, mapSize, receiver, slope, receiver.xy + 0.45 * spread) +
          sunCoverage(depths, mapSize, receiver, slope, receiver.xy - 0.45 * spread)) + 0.15 * (
          sunCoverage(depths, mapSize, receiver, slope, receiver.xy + 0.86 * spread) +
          sunCoverage(depths, mapSize, receiver, slope, receiver.xy - 0.86 * spread));
      }
      return mix(1.0, lit, intensity);
    }
    float lit = 0.0;
    for (int i = 0; i < 25; i++) {
      vec2 offset = filterDisk[i] * footprint + spread * dot(tangent, filterDisk[i]);
      lit += sunCoverage(depths, mapSize, receiver, slope, receiver.xy + offset);
    }
    return mix(1.0, lit / 25.0, intensity);
  }
#endif
`;

export function compileSoftShadows(shader, renderer) {
  const metric = sunFilters.get(renderer);
  if (!metric || !shader.fragmentShader.includes('#include <lights_fragment_begin>')) return;
  shader.uniforms.sunShadowMetric = metric;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + pcss)
    .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace(
      'getShadow( directionalShadowMap', 'filteredSunShadow( directionalShadowMap',
    ));
}
