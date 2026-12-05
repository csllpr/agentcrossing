import { beachGroundRects, surfaceAt } from '../content/terrain.js';

// The ground and water textures use different resolutions. Sample the same
// beach profile in world metres, respecting overlapping relief and channels.
export function sampleBeaches(map, spanX, spanZ, width, height, visit) {
  const dx = spanX / width, dz = spanZ / height;
  // Include the full sand-to-grass fade and its small grain variation.
  for (const { x0, x1, z0, z1 } of beachGroundRects(map, 0.72)) {
    const firstCol = Math.max(0, Math.ceil((x0 + spanX / 2) / dx - 0.5));
    const firstRow = Math.max(0, Math.ceil((z0 + spanZ / 2) / dz - 0.5));
    for (let row = firstRow; row < height; row++) {
      const z = (row + 0.5) * dz - spanZ / 2;
      if (z >= z1) break;
      for (let col = firstCol; col < width; col++) {
        const x = (col + 0.5) * dx - spanX / 2;
        if (x >= x1) break;
        const ground = surfaceAt(map, x, z);
        if (ground.kind !== 'road' && ground.kind !== 'river' && ground.kind !== 'bridge')
          visit(row * width + col, ground.height - map.terrain.seaLevel, x, z);
      }
    }
  }
}
