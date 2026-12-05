import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const screenVertex = `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

const depthShader = `
  uniform sampler2D sceneDepth;
  uniform vec2 clipRange;
  uniform bool orthographicView;
  float viewDepth(float z) {
    return orthographicView ? mix(clipRange.x, clipRange.y, z)
      : clipRange.x * clipRange.y / mix(clipRange.y, clipRange.x, z);
  }`;

// Integrate single scattering in low-lying mist. The samples use the same
// rendered-world coordinates and shadow map as the visible tree crowns.
const scatteringShader = `
  varying vec2 coord;
  ${depthShader}
  uniform mat4 inverseViewProjection, sunProjection;
  uniform vec3 sunDirection;
  uniform float groundLevel, mistDensity;
  #ifdef RAW_SUN_DEPTH
    uniform sampler2D sunDepth;
  #else
    uniform highp sampler2DShadow sunDepth;
  #endif
  vec3 unproject(float z) {
    vec4 world = inverseViewProjection * vec4(coord * 2. - 1., z * 2. - 1., 1.);
    return world.xyz / world.w;
  }
  float sunVisibility(vec3 point) {
    vec4 light = sunProjection * vec4(point, 1.);
    vec3 uvz = light.xyz / light.w;
    vec3 border = min(uvz, 1. - uvz);
    float coverage = smoothstep(0., .045, min(border.x, min(border.y, border.z)));
    #ifdef RAW_SUN_DEPTH
      float lit = step(uvz.z - .00045, texture2D(sunDepth, uvz.xy).r);
    #else
      float lit = texture(sunDepth, vec3(uvz.xy, uvz.z - .00045));
    #endif
    return mix(.55, lit, coverage);
  }
  void main() {
    float depth = texture2D(sceneDepth, coord).r;
    vec3 start = unproject(0.);
    vec3 ray = unproject(depth) - start;
    float lengthToSurface = length(ray);
    ray /= max(lengthToSurface, .001);
    const int samples = 32;
    float stride = min(lengthToSurface, 38.) / float(samples);
    // A fixed sub-step offset breaks up slice bands and avoids temporal flicker.
    float offset = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float transmission = 1., sunlight = 0.;
    for (int i = 0; i < samples; i++) {
      vec3 point = start + ray * ((float(i) + offset) * stride);
      float density = mistDensity * exp(-.32 * max(0., point.y - groundLevel));
      float stepTrans = exp(-density * stride);
      sunlight += transmission * (1. - stepTrans) * sunVisibility(point);
      transmission *= stepTrans;
    }
    float forwardScatter = pow(max(0., dot(ray, sunDirection)), 3.);
    float energy = sunlight * (.27 + 1.55 * forwardScatter);
    #ifdef PACKED_SCATTERING
      float z16 = floor(clamp(viewDepth(depth) / clipRange.y, 0., 1.) * 65535. + .5);
      gl_FragColor = vec4(energy * .5, 1.-transmission, floor(z16/256.)/255., mod(z16,256.)/255.);
    #else
      gl_FragColor = vec4(energy, 1.-transmission, viewDepth(depth), 1.);
    #endif
  }`;

const compositeShader = `
  varying vec2 coord;
  ${depthShader}
  uniform sampler2D sceneColour, scattering;
  uniform vec2 lowSize;
  uniform vec3 sunRadiance, airColour;
  void main() {
    vec2 grid = coord * lowSize - .5, f = fract(grid);
    float depth = viewDepth(texture2D(sceneDepth, coord).r);
    float total = .00001;
    vec2 light = vec2(0.);
    // A nearby face or thin branch should not borrow the haze behind it.
    for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
      vec2 corner = vec2(float(x), float(y));
      vec2 weights = mix(1.-f, f, corner);
      vec4 tap = texture2D(scattering, (floor(grid) + corner + .5) / lowSize);
      #ifdef PACKED_SCATTERING
        tap.r *= 2.;
        tap.b = dot(tap.ba, vec2(65280.,255.)) * clipRange.y / 65535.;
      #endif
      float weight = weights.x * weights.y * exp(-abs(tap.b-depth) / (.12+.035*depth));
      light += weight * tap.rg;
      total += weight;
    }
    light /= total;
    vec3 colour = texture2D(sceneColour, coord).rgb;
    gl_FragColor = vec4(colour * (1. - light.y) + airColour * light.y + sunRadiance * light.x, 1.);
    #include <colorspace_fragment>
  }`;

export function createVolumetricLighting(renderer, sun, daylight, groundLevel) {
  const size = new T.Vector2();
  let resources;
  function allocate() {
    const depth = new T.DepthTexture(1, 1, T.UnsignedIntType);
    const beauty = new T.WebGLRenderTarget(1, 1, {
      depthTexture: depth, colorSpace: T.SRGBColorSpace, samples: Math.min(4, renderer.capabilities.maxSamples),
    });
    const floating = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    const half = new T.WebGLRenderTarget(1, 1, {
      type: floating ? T.HalfFloatType : T.UnsignedByteType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false,
    });
    const uniforms = {
      sceneDepth: { value: depth }, sceneColour: { value: beauty.texture }, scattering: { value: half.texture },
      clipRange: { value: new T.Vector2() }, orthographicView: { value: false }, lowSize: { value: new T.Vector2() },
      inverseViewProjection: { value: new T.Matrix4() }, sunProjection: { value: sun.shadow.matrix },
      sunDirection: { value: new T.Vector3() }, sunDepth: { value: null }, groundLevel: { value: groundLevel },
      mistDensity: { value: 0 }, sunRadiance: { value: new T.Color() }, airColour: { value: new T.Color() },
    };
    const makeQuad = (fragmentShader) => new FullScreenQuad(new T.ShaderMaterial({
      uniforms, defines: floating ? {} : { PACKED_SCATTERING: 1 },
      vertexShader: screenVertex, fragmentShader, depthTest: false, depthWrite: false,
      blending: T.NoBlending,
    }));
    return { beauty, half, uniforms, scatter: makeQuad(scatteringShader), composite: makeQuad(compositeShader) };
  }
  function release() {
    if (!resources) return;
    const { beauty, half, scatter, composite } = resources;
    beauty.dispose();
    half.dispose();
    scatter.material.dispose();
    composite.material.dispose();
    // FullScreenQuad shares its triangle across effects; the renderer owns that geometry until teardown.
    resources = null;
  }
  function render(scene, camera) {
    resources ??= allocate();
    const { beauty, half, uniforms: u, scatter, composite } = resources;
    renderer.getDrawingBufferSize(size);
    beauty.setSize(size.x, size.y);
    half.setSize(Math.max(1, Math.ceil(size.x / 2)), Math.max(1, Math.ceil(size.y / 2)));
    const destination = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(beauty);
      renderer.render(scene, camera);
      const shadow = sun.shadow.map?.depthTexture;
      if (!shadow) {
        // A lost or restoring context can skip the shadow pass.
        renderer.setRenderTarget(destination);
        renderer.render(scene, camera);
        return;
      }
      const raw = shadow.compareFunction === null;
      if (raw !== !!scatter.material.defines.RAW_SUN_DEPTH) {
        if (raw) scatter.material.defines.RAW_SUN_DEPTH = 1;
        else delete scatter.material.defines.RAW_SUN_DEPTH;
        scatter.material.needsUpdate = true;
      }
      u.sunDepth.value = shadow;
      u.inverseViewProjection.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      u.clipRange.value.set(camera.near, camera.far);
      u.orthographicView.value = camera.isOrthographicCamera === true;
      u.lowSize.value.set(half.width, half.height);
      u.sunDirection.value.subVectors(sun.position, sun.target.position).normalize();
      const sunHeight = daylight.skyUniforms.sunDir.value.y;
      const grazingSun = 1 - T.MathUtils.smoothstep(sunHeight, .05, .72);
      const daylightFade = T.MathUtils.smoothstep(sunHeight, -.08, .12);
      u.mistDensity.value = T.MathUtils.lerp(.014, .045, grazingSun) * daylightFade;
      u.sunRadiance.value.copy(sun.color).multiplyScalar(sun.intensity * .81);
      u.airColour.value.copy(daylight.skyUniforms.horizonColor.value).multiplyScalar(.20);
      renderer.setRenderTarget(half);
      scatter.render(renderer);
      renderer.setRenderTarget(destination);
      composite.render(renderer);
    } finally {
      renderer.setRenderTarget(destination);
    }
  }
  return { render, dispose: release };
}
