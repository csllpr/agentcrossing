import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOShader, generateMagicSquareNoise } from 'three/addons/shaders/GTAOShader.js';

// The composite is seen only by the current Play camera, never by the planar reflection.
const COMPOSITE_LAYER = 2;

const packNormal = /* glsl */`
  vec2 packAoNormal(vec3 n) {
    n /= abs(n.x) + abs(n.y) + abs(n.z);
    return n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * mix(vec2(-1), vec2(1), step(vec2(0), n.xy));
  }
`;
// Without a renderable float format, use the same guide in normalized bytes.
// Log depth reserves precision for near contacts. AO is fully faded before 48 m.
const fieldStorage = /* glsl */`
  vec4 packField(float occlusion, vec2 octNormal, float depth) {
    #ifdef AO_BYTE_STORAGE
      return vec4(occlusion, octNormal * 0.5 + 0.5, log2(1.0 + min(depth, 48.0)) / log2(49.0));
    #else
      return vec4(occlusion, octNormal, depth);
    #endif
  }
  vec4 unpackField(vec4 value) {
    #ifdef AO_BYTE_STORAGE
      return vec4(value.r, value.gb * 2.0 - 1.0, exp2(value.a * log2(49.0)) - 1.0);
    #else
      return value;
    #endif
  }
`;
const unpackNormal = /* glsl */`
  vec3 unpackAoNormal(vec2 e) {
    vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
    n.xy += mix(vec2(1), vec2(-1), step(vec2(0), n.xy)) * max(-n.z, 0.0);
    return normalize(n);
  }
  float surfaceWeight(vec4 tap, float depth, vec3 normal) {
    // A half-res sample across a silhouette or opposing wall must not darken this surface.
    if (tap.a <= 0.0) return 0.0;
    float sameDepth = max(0.0, 1.0 - abs(tap.a - depth) / (0.06 + depth * 0.013));
    return sameDepth * sameDepth * pow(max(0.0, dot(unpackAoNormal(tap.gb), normal)), 6.0);
  }
`;
const screenVertex = /* glsl */`
  varying vec2 screenUv;
  void main() {
    screenUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

function makeBuffers(horizon, renderer) {
  const floatTarget = renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float');
  const storageDefines = floatTarget ? {} : { AO_BYTE_STORAGE: 1 };
  const guide = new T.WebGLRenderTarget(1, 1, { minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  guide.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const half = new T.WebGLRenderTarget(1, 1, {
    type: floatTarget ? T.HalfFloatType : T.UnsignedByteType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false,
  });
  const filtered = half.clone();
  const noise = generateMagicSquareNoise(5);
  const uniforms = T.UniformsUtils.clone(GTAOShader.uniforms);
  uniforms.tDepth.value = guide.depthTexture;
  uniforms.tNormal.value = guide.texture;
  uniforms.tNoise.value = noise;
  uniforms.radius.value = 0.8;
  uniforms.thickness.value = 0.9;
  uniforms.scale.value = 1.65;
  const gtao = new T.ShaderMaterial({
    name: 'Half-resolution GTAO',
    uniforms,
    defines: { ...GTAOShader.defines, ...storageDefines, SAMPLES: 12, FRAGMENT_OUTPUT: 'packField(ao, packAoNormal(viewNormal), -viewPos.z)' },
    vertexShader: GTAOShader.vertexShader,
    fragmentShader: fieldStorage + packNormal + GTAOShader.fragmentShader,
    depthWrite: false, depthTest: false, blending: T.NoBlending,
  });
  const denoise = new T.ShaderMaterial({
    name: 'Bilateral GTAO denoise',
    defines: storageDefines,
    uniforms: { field: { value: half.texture } },
    vertexShader: screenVertex,
    fragmentShader: /* glsl */`
      uniform sampler2D field;
      ${fieldStorage}
      ${unpackNormal}
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        ivec2 edge = textureSize(field, 0) - 1;
        vec4 center = unpackField(texelFetch(field, p, 0));
        if (center.a == 0.0) { gl_FragColor = vec4(1, 0, 0, 0); return; }
        vec3 n = unpackAoNormal(center.gb);
        float sum = 0.0, weight = 0.0;
        // The rotation noise repeats every five half-resolution pixels. Average
        // one complete tile on continuous surfaces so its pattern doesn't print
        // through eaves, garments and other broad contact shadows.
        for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
          vec4 tap = unpackField(texelFetch(field, clamp(p + ivec2(x,y), ivec2(0), edge), 0));
          float w = surfaceWeight(tap, center.a, n);
          sum += tap.r * w; weight += w;
        }
        gl_FragColor = packField(sum / max(weight, 0.0001), center.gb, center.a);
      }`,
    depthWrite: false, depthTest: false, blending: T.NoBlending,
  });
  const composite = new T.ShaderMaterial({
    name: 'Bilateral GTAO upsample',
    defines: storageDefines,
    uniforms: {
      field: { value: filtered.texture }, normals: { value: guide.texture }, depthMap: { value: guide.depthTexture },
      clipRange: { value: new T.Vector2() }, perspective: { value: true },
    },
    vertexShader: screenVertex,
    fragmentShader: /* glsl */`
      uniform sampler2D field, normals, depthMap;
      uniform vec2 clipRange;
      uniform bool perspective;
      varying vec2 screenUv;
      #include <packing>
      ${fieldStorage}
      ${unpackNormal}
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy);
        float d = texelFetch(depthMap, p, 0).x;
        if (d >= 1.0) discard;
        float z = -(perspective ? perspectiveDepthToViewZ(d, clipRange.x, clipRange.y)
                               : orthographicDepthToViewZ(d, clipRange.x, clipRange.y));
        vec4 guide = texelFetch(normals, p, 0);
        vec3 n = normalize(guide.rgb * 2.0 - 1.0);
        ivec2 size = textureSize(field, 0);
        vec2 coord = screenUv * vec2(size) - 0.5;
        ivec2 base = ivec2(floor(coord));
        vec2 f = fract(coord);
        float sum = 0.0, weight = 0.0;
        for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
          vec4 tap = unpackField(texelFetch(field, clamp(base + ivec2(x,y), ivec2(0), size - 1), 0));
          float w = (x == 0 ? 1.0 - f.x : f.x) * (y == 0 ? 1.0 - f.y : f.y) * surfaceWeight(tap, z, n);
          sum += (1.0 - tap.r) * w; weight += w;
        }
        // Fade a poorly represented silhouette instead of amplifying a nearly
        // rejected half-resolution neighbour into a full-strength contact.
        float shadow = sum / max(weight, 0.25) * (1.0 - smoothstep(25.0, 42.0, z));
        if (shadow < 0.001) discard;
        // Omitted opaque foreground (including water) already owns its depth in the beauty pass.
        float halfPixelDepth = exp2(guide.a * 255.0 / 8.0 - 24.0);
        gl_FragDepth = max(0.0, d - halfPixelDepth - 0.00000012);
        gl_FragColor = vec4(vec3(1.0 - 0.76 * shadow), 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, depthTest: true,
    blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor,
    blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    toneMapped: false,
  });
  const geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const overlay = new T.Mesh(geometry, composite);
  overlay.name = 'Opaque surface occlusion';
  overlay.layers.set(COMPOSITE_LAYER);
  overlay.userData.managesLocations = true;
  overlay.frustumCulled = false;
  overlay.renderOrder = -10000; // Transparent water, decals, and gameplay cues draw afterward.
  const normals = new Map();
  function normalFor(material) {
    const bent = horizon.usesBend(material);
    const key = material.side + (bent ? 3 : 0);
    if (!normals.has(key)) {
      const normal = new T.MeshNormalMaterial({ side: material.side, blending: T.NoBlending });
      normal.onBeforeCompile = (shader) => {
        // A single guide depth is tested against every MSAA sample of the
        // receiver. Round the triangle's depth extent up in eighth-stops
        // from 2^-24 so the guide's spare byte bounds every covered sample.
        // Eight steps per octave cover a 24-bit depth buffer. Round up to
        // enclose the nearest sample after quantization.
        shader.fragmentShader = shader.fragmentShader.replace(/}\s*$/, `
          float halfPixelDepth = 0.5 * fwidth(gl_FragCoord.z);
          gl_FragColor.a = ceil(8.0 * (log2(max(halfPixelDepth, exp2(-24.0))) + 24.0)) / 255.0;
        }`);
      };
      if (bent) horizon.bendAuxiliaryMaterial(normal);
      normals.set(key, normal);
    }
    return normals.get(key);
  }
  const quad = new FullScreenQuad(gtao);
  return {
    guide, half, filtered, gtao, denoise, composite, overlay, normalFor, quad,
    dispose() {
      overlay.removeFromParent();
      geometry.dispose(); guide.dispose(); half.dispose(); filtered.dispose();
      // FullScreenQuad shares its geometry with other effects on the renderer.
      noise.dispose(); gtao.dispose(); denoise.dispose(); composite.dispose();
      for (const material of normals.values()) material.dispose();
    },
  };
}

export function createAmbientOcclusion(renderer, scene, horizon) {
  const size = new T.Vector2(), color = new T.Color();
  const replaced = [], hidden = [];
  let buffers = null, view = null;
  function setEnabled(enabled) {
    if (enabled === !!buffers) return;
    if (enabled) {
      buffers = makeBuffers(horizon, renderer);
      scene.add(buffers.overlay);
    } else {
      view?.layers.disable(COMPOSITE_LAYER);
      view = null;
      buffers.dispose();
      buffers = null;
    }
  }
  function update(camera) {
    if (!buffers) return;
    if (camera !== view) {
      view?.layers.disable(COMPOSITE_LAYER);
      view = camera;
      camera.layers.enable(COMPOSITE_LAYER);
    }
    const { guide, half, filtered, gtao, denoise, composite, normalFor, quad } = buffers;
    renderer.getDrawingBufferSize(size);
    guide.setSize(size.x, size.y);
    half.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
    filtered.setSize(half.width, half.height);
    gtao.uniforms.resolution.value.set(half.width, half.height);
    gtao.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    gtao.uniforms.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    const perspective = camera.isPerspectiveCamera === true;
    if (gtao.defines.PERSPECTIVE_CAMERA !== Number(perspective)) {
      gtao.defines.PERSPECTIVE_CAMERA = Number(perspective);
      gtao.needsUpdate = true;
    }
    composite.uniforms.clipRange.value.set(camera.near, camera.far);
    composite.uniforms.perspective.value = perspective;
    const target = renderer.getRenderTarget(), background = scene.background;
    const alpha = renderer.getClearAlpha(), autoClear = renderer.autoClear;
    const autoClearColor = renderer.autoClearColor, autoClearDepth = renderer.autoClearDepth;
    const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const shadowAuto = renderer.shadowMap.autoUpdate, shadowDirty = renderer.shadowMap.needsUpdate;
    renderer.getClearColor(color);
    try {
      scene.background = null;
      renderer.autoClear = renderer.autoClearColor = renderer.autoClearDepth = true;
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      renderer.setClearColor(0, 0);
      scene.traverseVisible((object) => {
        if (!object.isMesh && !object.isLine && !object.isSprite && !object.isPoints) return;
        const material = object.material;
        if (!object.isMesh || object.isInstancedMesh || !material.visible || material.transparent ||
            material.isShaderMaterial || material.userData.windowLight || object.userData.omitAmbientOcclusion || object.userData.omitWaterReflection) {
          object.visible = false;
          hidden.push(object);
          return;
        }
        replaced.push(object, material);
        object.material = normalFor(material);
      });
      renderer.setRenderTarget(guide);
      renderer.render(scene, camera);
      renderer.setRenderTarget(half);
      quad.material = gtao;
      quad.render(renderer);
      renderer.setRenderTarget(filtered);
      quad.material = denoise;
      quad.render(renderer);
    } finally {
      for (let i = 0; i < replaced.length; i += 2) replaced[i].material = replaced[i + 1];
      replaced.length = 0;
      for (const object of hidden) object.visible = true;
      hidden.length = 0;
      scene.background = background;
      renderer.shadowMap.autoUpdate = shadowAuto;
      renderer.shadowMap.needsUpdate = shadowDirty;
      renderer.autoClear = autoClear;
      renderer.autoClearColor = autoClearColor;
      renderer.autoClearDepth = autoClearDepth;
      renderer.setClearColor(color, alpha);
      renderer.setRenderTarget(target, face, level);
    }
  }
  return { setEnabled, update, dispose: () => setEnabled(false) };
}
