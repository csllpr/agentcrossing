import * as T from 'three';
import { random } from './geometry.js';

// Start and end in the same palette. Interpolate light and sky in linear RGB.
const palettes = [
  // Hour, upper sky, horizon, sky fill, ground bounce, key light, fill/key intensity, night amount.
  [0, '#111b3d', '#46547f', '#adc0ff', '#8b82a8', '#b3d3ff', 0.66, 0.5, 1],
  [4, '#182248', '#54547d', '#adbde9', '#8c829d', '#bbd4ff', 0.65, 0.43, 1],
  [5.25, '#514a79', '#d89799', '#b8afda', '#b28b9d', '#e9c3aa', 0.81, 0.3, 0.65],
  [6.25, '#929acf', '#ffd69d', '#ffe1cd', '#d2a19b', '#ffc383', 1.1, 1.04, 0.16],
  [8.5, '#86c5e1', '#eef0ce', '#e5f2fc', '#d2bd9e', '#ffe1a4', 1.58, 1.95, 0],
  [12, '#87c8e6', '#e5f1e4', '#e3f2ff', '#d2c4ab', '#ffedcf', 1.74, 2.1, 0],
  [15.5, '#83bddb', '#f7e6bc', '#e9edf4', '#d4ba9a', '#ffe0a7', 1.6, 1.88, 0],
  [17.25, '#ad96c7', '#ffbf83', '#f2d8da', '#c79990', '#ffae65', 1.28, 1.55, 0.1],
  [18.25, '#785788', '#fa9a83', '#ceb8d7', '#ab8398', '#ff955f', 0.94, 0.84, 0.47],
  [19.5, '#343662', '#a07c9d', '#a5aedc', '#8b7c9b', '#d1c8ff', 0.68, 0.39, 0.85],
  [21, '#162147', '#52608a', '#afc0f5', '#8b81a5', '#bcd7ff', 0.66, 0.48, 1],
  [24, '#111b3d', '#46547f', '#adc0ff', '#8b82a8', '#b3d3ff', 0.66, 0.5, 1],
].map(([hour, top, horizon, sky, ground, key, fillPower, keyPower, night]) => ({
  hour,
  top: new T.Color(top),
  horizon: new T.Color(horizon),
  sky: new T.Color(sky),
  ground: new T.Color(ground),
  key: new T.Color(key),
  fillPower,
  keyPower,
  night,
}));

// One equirectangular mask for the lifetime of the scene. Red holds cloud
// cover, green holds stars. Both cameras sample it by direction.
function makeSkyMask() {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 2048),
    h = (canvas.height = 1024);
  const ctx = canvas.getContext('2d');
  const rng = random(9301);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2200; i++) {
    const x = rng() * w,
      y = rng() * h * 0.53;
    const r = 0.46 + rng() ** 4 * 1.35;
    ctx.fillStyle = 'rgba(0,255,0,' + (0.55 + rng() * 0.45) + ')';
    // Stretch towards the poles to compensate for the map projection.
    ctx.beginPath();
    ctx.ellipse(x, y, r / Math.max(0.15, Math.sin((Math.PI * y) / h)), r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 29; i++) {
    const x = ((i + rng() * 0.6) * w) / 29;
    const y = h * (0.18 + 0.3 * Math.sqrt(rng()));
    const width = 34 + rng() * 90;
    const height = 6 + rng() * 11;
    const bank = new Path2D();
    for (let j = 0; j < 10; j++) {
      const u = j / 9,
        radius = 0.3 + Math.sin(u * Math.PI) * (0.4 + rng() * 0.7);
      const cx = x + (u - 0.5) * width,
        cy = y - height * Math.sin(u * Math.PI) * 0.45;
      for (const shift of [-w, 0, w]) {
        bank.moveTo(cx + shift + width * 0.18 * radius, cy);
        bank.ellipse(cx + shift, cy, width * 0.18 * radius, height * radius, 0, 0, 2 * Math.PI);
      }
    }
    const gradient = ctx.createLinearGradient(0, y - height * 1.5, 0, y + height);
    gradient.addColorStop(0, '#ef0000');
    gradient.addColorStop(1, '#700000');
    ctx.fillStyle = gradient;
    ctx.fill(bank);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = T.RepeatWrapping;
  return texture;
}

// The sky and its reflection use the same world directions and clock palette.
export const skyPaletteShader = `
  uniform vec3 topColor, horizonColor, sunDir, moonDir;
  uniform float night;
  vec2 skyMapUV(vec3 ray) {
    return vec2(atan(ray.z, ray.x) * 0.15915494 + 0.5, asin(clamp(ray.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  }
  vec3 skyGradient(vec3 ray, float highEdge, float twilight) {
    vec3 sky = mix(horizonColor, topColor, smoothstep(-0.06, highEdge, ray.y));
    float sunshine = clamp(dot(ray, sunDir), 0.0, 1.0);
    return mix(sky, vec3(1.0, 0.57, 0.26), pow(sunshine, 8.0) * twilight * (1.0 - night) * 0.52);
  }
  vec3 cloudColor(float twilight) {
    return mix(mix(vec3(1.0, 0.98, 0.9), horizonColor, twilight * 0.46), mix(topColor, horizonColor, 0.55), night);
  }
`;

function createSky(scene) {
  const mask = makeSkyMask();
  const uniforms = {
    mask: { value: mask },
    topColor: { value: new T.Color() },
    horizonColor: { value: new T.Color() },
    sunDir: { value: new T.Vector3() },
    moonDir: { value: new T.Vector3() },
    night: { value: 0 },
    firstPerson: { value: false },
  };
  const material = new T.ShaderMaterial({
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: `
      varying vec2 skyUV;
      varying vec3 worldRay;
      void main() {
        skyUV = position.xy * 0.5 + 0.5;
        vec3 ray = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0);
        worldRay = (vec4(ray, 0.0) * viewMatrix).xyz;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }`,
    fragmentShader: `
      ${skyPaletteShader}
      uniform sampler2D mask;
      uniform bool firstPerson;
      varying vec2 skyUV;
      varying vec3 worldRay;
      void main() {
        vec3 plate = vec3((skyUV.x - 0.5) * 1.85, (skyUV.y - 0.64) * 1.4, -1.0);
        vec3 ray = normalize(firstPerson ? worldRay : plate);
        vec2 ink = texture2D(mask, skyMapUV(ray)).rg;
        float twilight = 1.0 - smoothstep(0.0, 0.6, abs(sunDir.y));
        vec3 sky = skyGradient(ray, firstPerson ? 0.76 : 0.46, twilight);
        sky += vec3(0.70, 0.63, 0.52) * ink.g * smoothstep(0.5,0.96,night) * smoothstep(-0.01, 0.13, ray.y);
        float sunDist = length(ray - sunDir);
        float moonDist = length(ray - moonDir);
        float sunUp = smoothstep(-0.04, 0.02, sunDir.y);
        sky += vec3(0.45,0.31,0.16) * exp(-sunDist * 25.0) * sunUp;
        sky = mix(sky, vec3(1.0,0.94,0.75), (1.0 - smoothstep(0.025,0.029,sunDist)) * sunUp);
        sky += vec3(0.12,0.15,0.26) * exp(-moonDist * 25.0) * night;
        sky = mix(sky, vec3(0.83,0.91,1.0), (1.0 - smoothstep(0.030,0.034,moonDist)) * night);
        gl_FragColor = vec4(mix(sky, cloudColor(twilight), ink.r * 0.81),1.0);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10000;
  scene.add(mesh);
  return {
    uniforms,
    mesh,
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      mask.dispose();
    },
  };
}

export function createDaylight(scene, sunLight) {
  const fill = scene.children.find((light) => light.isHemisphereLight);
  const sky = createSky(scene);
  const { uniforms } = sky;
  const offset = new T.Vector3();
  // Tilt the daily arcs across the street grid. Positive X is east.
  const east = new T.Vector3(0.6, 0, 0.8);
  const midday = new T.Vector3(-8, 15, 6).normalize();
  const moonEast = new T.Vector3(0.98, 0, 0.2).normalize();
  const midnight = new T.Vector3(0.16, 0.26, -0.98).normalize();
  let last = NaN;
  function update(minutes, firstPerson, indoors = false) {
    if (sky.mesh.visible === indoors) {
      sky.mesh.visible = !indoors;
      scene.background.set(indoors ? '#dfddce' : '#bfdfda');
    }
    uniforms.firstPerson.value = firstPerson;
    // At real-time speed a game-second is already a sub-pixel shift in the sky.
    const second = Math.floor(minutes * 60);
    if (second === last) return offset;
    last = second;
    const hour = second / 3600;
    const i = palettes.findIndex((p) => p.hour > hour);
    const a = palettes[i - 1],
      b = palettes[i];
    const t = T.MathUtils.smoothstep(hour, a.hour, b.hour);
    const blend = (to, k) => to.lerpColors(a[k], b[k], t);
    blend(uniforms.topColor.value, 'top');
    blend(uniforms.horizonColor.value, 'horizon');
    blend(fill.color, 'sky');
    blend(fill.groundColor, 'ground');
    blend(sunLight.color, 'key');
    fill.intensity = T.MathUtils.lerp(a.fillPower, b.fillPower, t);
    sunLight.intensity = T.MathUtils.lerp(a.keyPower, b.keyPower, t);
    const night = (uniforms.night.value = T.MathUtils.lerp(a.night, b.night, t));
    scene.fog.color.copy(uniforms.horizonColor.value).lerp(uniforms.topColor.value, 0.27);
    const angle = ((hour - 6) * Math.PI) / 12;
    const sun = uniforms.sunDir.value
      .copy(east)
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(midday, Math.sin(angle));
    const moon = uniforms.moonDir.value
      .copy(moonEast)
      .multiplyScalar(-Math.cos(angle))
      .addScaledVector(midnight, -Math.sin(angle));
    const moonlit = T.MathUtils.smoothstep(-sun.y, -0.12, 0.12);
    offset.copy(sun).lerp(moon, moonlit);
    offset.y = Math.max(0.29, offset.y);
    offset.normalize().multiplyScalar(Math.sqrt(325));
    return offset;
  }
  return {
    update,
    skyUniforms: uniforms,
    get nightAmount() {
      return uniforms.night.value;
    },
    dispose: sky.dispose,
  };
}
