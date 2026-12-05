import * as T from 'three';
import { random } from './geometry.js';

// Each channel covers the same four metres. Hardware mipmaps filter blades,
// grit and mortar into their average colour as the ground recedes.
const tileMetres = 4;
const brushSize = 512;
const pixelsPerMetre = 256;
const resolution = tileMetres * pixelsPerMetre;
const gray = (value) => 'rgb(' + [value, value, value].join(',') + ')';

function periodicMark(x, y, radius, draw) {
  const dx = x < radius ? brushSize : x > brushSize - radius ? -brushSize : 0;
  const dy = y < radius ? brushSize : y > brushSize - radius ? -brushSize : 0;
  draw(x, y);
  if (dx) draw(x + dx, y);
  if (dy) draw(x, y + dy);
  if (dx && dy) draw(x + dx, y + dy);
}

function turf(ctx, rng) {
  for (let i = 0; i < 2050; i++) {
    const x = rng() * brushSize, y = rng() * brushSize;
    const lean = rng() * 8 - 4, h = 2 + rng() * 6, spread = 1.4 + rng() * 2.3;
    ctx.fillStyle = gray(Math.round(97 + rng() * 62));
    periodicMark(x, y, 12, (u, v) => {
      ctx.beginPath();
      ctx.moveTo(u - spread, v);
      ctx.quadraticCurveTo(u - spread * 0.65, v - h * 0.5, u - spread + lean, v - h);
      ctx.lineTo(u, v - 2);
      ctx.lineTo(u + spread + lean, v - h * 0.7);
      ctx.quadraticCurveTo(u + 3, v - 2, u + 2, v);
      ctx.fill();
    });
  }
}

function gravel(ctx, rng) {
  for (let i = 0; i < 4400; i++) {
    const x = rng() * brushSize, y = rng() * brushSize;
    const r = 0.5 + 2.9 * rng() ** 3, angle = rng() * Math.PI;
    const tone = Math.round(88 + rng() * 77);
    periodicMark(x, y, 5, (u, v) => {
      ctx.fillStyle = gray(tone);
      ctx.beginPath();
      ctx.ellipse(u, v, r, r * 0.65, angle, 0, 2 * Math.PI);
      ctx.fill();
      if (r > 2.3) {
        ctx.fillStyle = '#aaa';
        ctx.fillRect(u - 0.7, v - 1, r * 0.65, 1);
      }
    });
  }
}

function paving(ctx, rng) {
  ctx.fillStyle = '#474747';
  ctx.fillRect(0, 0, brushSize, brushSize);
  const rowHeight = brushSize / 10, pitch = brushSize / 6;
  for (let row = 0; row < 10; row++) {
    let x = -pitch * (row % 2) / 2;
    const start = x;
    for (let col = 0; col < 6; col++) {
      const end = start + pitch * (col + 1) + (col === 5 ? 0 : (rng() - 0.5) * 17);
      const tone = Math.round(119 + rng() * 24), chip = 1 + rng() * 4;
      for (const offset of [0, brushSize]) {
        const left = x + offset + 1, right = end + offset - 1;
        const top = row * rowHeight + 1, bottom = top + rowHeight - 2;
        ctx.fillStyle = gray(tone);
        ctx.beginPath();
        ctx.moveTo(left + chip, top);
        ctx.lineTo(right - 2, top + 0.6);
        ctx.lineTo(right, top + 3);
        ctx.lineTo(right - 0.6, bottom - chip);
        ctx.lineTo(right - chip, bottom);
        ctx.lineTo(left + 2, bottom - 0.5);
        ctx.lineTo(left, bottom - 3);
        ctx.lineTo(left + 0.5, top + chip);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = gray(tone + 17);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(left + 1.5, bottom - 5);
        ctx.lineTo(left + 1.5, top + chip);
        ctx.lineTo(left + chip, top + 1);
        ctx.lineTo(right - 4, top + 1.5);
        ctx.stroke();
      }
      x = end;
    }
  }
  // Mineral inclusions sit below the scale of a single dressed block.
  ctx.globalAlpha = 0.32;
  gravel(ctx, rng);
  ctx.globalAlpha = 1;
}

function detailTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = resolution;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(resolution / brushSize, resolution / brushSize);
  const data = new Uint8Array(resolution * resolution * 4).fill(255);
  for (const [channel, paint] of [turf, gravel, paving].entries()) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, brushSize, brushSize);
    const rng = random(7412 + channel);
    paint(ctx, rng);
    // Soft mineral/turf mottling and sub-centimetre grain break up the flat
    // areas between silhouettes without outlining every mark at town scale.
    for (let i = 0; i < 175; i++) {
      const x = rng() * brushSize, y = rng() * brushSize, r = 5 + rng() * 16;
      const tint = i % 2 ? '255,255,255' : '0,0,0';
      periodicMark(x, y, r, (u, v) => {
        const wash = ctx.createRadialGradient(u, v, 0, u, v, r);
        wash.addColorStop(0, 'rgba(' + tint + ',0.08)');
        wash.addColorStop(1, 'rgba(' + tint + ',0)');
        ctx.fillStyle = wash;
        ctx.fillRect(u - r, v - r, 2 * r, 2 * r);
      });
    }
    const pixels = ctx.getImageData(0, 0, resolution, resolution).data;
    for (let i = 0; i < pixels.length; i += 4) data[i + channel] = pixels[i] + Math.round((rng() - 0.5) * 7);
  }
  const texture = new T.DataTexture(data, resolution, resolution);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function groundMaterial(colorMap, surfaceMask, span) {
  const detail = detailTexture();
  const material = new T.MeshLambertMaterial({ map: colorMap });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.groundDetail = { value: detail };
    shader.uniforms.groundMask = { value: surfaceMask };
    shader.uniforms.groundTiles = { value: span / tileMetres };
    shader.fragmentShader = `
      uniform sampler2D groundDetail;
      uniform sampler2D groundMask;
      uniform float groundTiles;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 road = texture2D(groundMask, vMapUv).rg;
      vec3 weights = vec3(1.0 - road.r - road.g, road);
      vec2 metresUV = (vMapUv - 0.5) * vec2(groundTiles, -groundTiles);
      vec3 grain = texture2D(groundDetail, metresUV).rgb;
      diffuseColor.rgb *= 2.0 * dot(weights, grain);
    `);
  };
  material.addEventListener('dispose', () => {
    surfaceMask.dispose();
    detail.dispose();
  });
  return material;
}
