import * as T from 'three';

// A thin, tapered grain mark lies along the long axis of a plank.
const grainMark = new T.BufferGeometry();
grainMark.setAttribute('position', new T.Float32BufferAttribute([
  0, 0, -0.5, -0.5, 0, 0.08, 0.3, 0, 0.5,
  0, 0, -0.5, 0.3, 0, 0.5, 0.4, 0, 0.03,
], 3));
grainMark.computeVertexNormals();

export function dressPlank(builder, point, along, top, pitch, width, eastWest, rng) {
  const nailRadius = Math.min(0.018, pitch * 0.08, width * 0.06);
  for (const side of [-1, 1]) {
    const at = along + side * pitch * (0.10 + rng() * 0.16);
    builder.piece(grainMark, side < 0 ? '#ac8159' : '#cba276',
      point(at, top + 0.001, (rng() - 0.5) * width * 0.38),
      [Math.min(0.025, pitch * 0.08), 1, width * (0.16 + 0.35 * rng())],
      [0, eastWest ? 0 : Math.PI / 2, 0]);
    builder.cylinder(point(along, top + 0.002, side * width * 0.39), nailRadius, nailRadius, 0.004, '#826c55', 6);
  }
}
