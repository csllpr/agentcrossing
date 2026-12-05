import { BODY_RADIUS, containsFeature, elevationAboveBase } from '../content/terrain.js';

const epsilon = 1e-8;
const square = [[0, 0], [0, 1], [1, 1], [1, 0]];

// Each feature side gets an exact row, even for very narrow channels. The
// background tessellation also carries the distant curvature of the town lens.
function divisions(extent, features, axis, size) {
  const half = extent / 2;
  const cuts = [-half, half];
  for (const f of features) {
    for (const sign of [-1, 1]) cuts.push(Math.max(-half, Math.min(half, f[axis] + sign * f[size] / 2)));
  }
  cuts.sort((a, b) => a - b);
  const result = [-half];
  const pitch = Math.max(1.25, extent / 84);
  for (const end of cuts) {
    const start = result.at(-1);
    const length = end - start;
    if (length <= epsilon) continue;
    const count = Math.ceil(length / pitch);
    for (let i = 1; i < count; i++) result.push(start + (i / count) * length);
    result.push(end);
  }
  return result;
}

function makeCell(map, features, x, z) {
  const relief = [];
  for (const f of features) {
    if (!containsFeature(f, x, z)) continue;
    if (f.kind === 'river') return null;
    if (f.kind !== 'bridge') relief.push(f);
  }
  return { base: map.terrain.baseHeight, relief };
}

// Use a cell's own landforms at its corners. An inclusive point query at a
// shared rim would otherwise pull the low meadow up to its neighbour's height.
function height(cell, u, v) {
  if (!cell.relief.length) return cell.base;
  let rise = -Infinity;
  for (const f of cell.relief) rise = Math.max(rise, elevationAboveBase(f, u, v));
  return cell.base + rise;
}

function distanceToBox(x, z, f) {
  return Math.hypot(Math.max(0, Math.abs(x - f.x) - f.width / 2), Math.max(0, Math.abs(z - f.z) - f.depth / 2));
}

function contourCurves(nodes, features) {
  const fixed = features.filter((f) => f.kind === 'slope' || f.kind === 'bridge');
  const raised = features.filter((f) => f.kind === 'height' || f.kind === 'slope');
  const turns = [];
  const junctions = [];
  for (const node of nodes) {
    const arms = node.arms;
    if (!arms.length) continue;
    const du = arms.reduce((s, arm) => s + arm.du, 0);
    const dv = arms.reduce((s, arm) => s + arm.dv, 0);
    if (arms.length === 2 && du === 0 && dv === 0) continue;
    junctions.push(node);
    if (arms.length !== 2 || Math.abs(du) !== 1 || Math.abs(dv) !== 1) continue;
    if (fixed.some((f) => distanceToBox(node.u, node.v, f) <= epsilon)) continue;
    turns.push({ node, du, dv, radius: arms.some((a) => a.kind === 'cliff') ? 0.72 : 1.78 });
  }
  for (const turn of turns) {
    for (const other of junctions) {
      if (other === turn.node) continue;
      const spacing = Math.abs(other.u - turn.node.u) + Math.abs(other.v - turn.node.v);
      turn.radius = Math.min(turn.radius, spacing * 0.47);
    }
  }

  function warp(node) {
    const { u, v } = node;
    let dx = 0, dz = 0, waveWeight = 1;
    // Pull a right angle toward both of its arms on a quadratic arc. Apply
    // the same displacement to nearby cells on both sides, including at
    // concave corners. This keeps the top and the foot of an inland wall joined.
    for (const turn of turns) {
      const d = Math.abs(u - turn.node.u) + Math.abs(v - turn.node.v);
      const t = d / turn.radius;
      waveWeight = Math.min(waveWeight, Math.max(0, d - turn.radius * 1.7));
      if (t >= 1.7) continue;
      // Centre the arc between the two permissible rim offsets. A constant
      // translation preserves its tangent through the bend, then eases back
      // to the regular bank on the straight stretch beyond each arm.
      const fade = Math.min(1, (1.7 - t) / 0.7);
      const pull = turn.radius * (0.25 * Math.max(0, 1 - t) ** 2 - 0.125 * fade * fade * (3 - 2 * fade));
      dx += turn.du * pull;
      dz += turn.dv * pull;
    }
    let reliefDistance = Infinity, fixedDistance = Infinity;
    for (const f of raised) reliefDistance = Math.min(reliefDistance, distanceToBox(u, v, f));
    for (const f of fixed) fixedDistance = Math.min(fixedDistance, distanceToBox(u, v, f));
    const limit = 0.13 + (BODY_RADIUS - 0.13) * Math.min(1, reliefDistance);
    const wave = limit * waveWeight;
    dx += wave * (0.52 * Math.sin(v * 0.78 + u * 0.13) + 0.33 * Math.sin(v * 1.61 - u * 0.21 + 0.6));
    dz += wave * (0.53 * Math.sin(u * 0.69 - v * 0.21 + 1) + 0.30 * Math.sin(u * 1.39 + v * 0.34));
    // The ground meets the rigid ends of decks and the complete authored
    // slope in place. Even at an exposed corner the rim stays within a footfall.
    const strength = Math.min(1, fixedDistance) * Math.min(1, limit / (Math.hypot(dx, dz) || 1));
    node.x = u + dx * strength;
    node.z = v + dz * strength;
  }
  nodes.forEach(warp);

  return { warp, turns };
}

const point = (node, y) => ({ x: node.x, y, z: node.z, u: node.u, v: node.v });

// Where two inclines overlap their upper surface has a crease. A triangle
// spanning that crease would bridge the hollow and could cover the waterline.
function addTopTriangle(top, cell, triangle) {
  const rise = (f, p) => elevationAboveBase(f, p.u, p.v);
  if (cell.relief.length < 2 || cell.relief.some((f) =>
    triangle.every((p) => cell.base + rise(f, p) >= p.y - epsilon))) {
    top.push(triangle);
    return;
  }
  for (const [index, f] of cell.relief.entries()) {
    let polygon = triangle;
    for (const [j, other] of cell.relief.entries()) {
      if (f === other) continue;
      const offsets = polygon.map((p) => rise(f, p) - rise(other, p));
      if (offsets.every((d) => d <= epsilon) && (j < index || offsets.some((d) => d < -epsilon))) {
        polygon = [];
        break;
      }
      if (offsets.every((d) => d >= -epsilon)) continue;
      const clipped = [];
      for (const [i, a] of polygon.entries()) {
        const next = (i + 1) % polygon.length, b = polygon[next];
        const da = offsets[i], db = offsets[next];
        if (da >= -epsilon) clipped.push(a);
        if ((da > epsilon && db < -epsilon) || (da < -epsilon && db > epsilon)) {
          const t = da / (da - db);
          clipped.push({ u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t,
            x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
        }
      }
      polygon = clipped;
    }
    const face = polygon.map((p) => point(p, cell.base + rise(f, p)));
    for (let i = 2; i < face.length; i++) top.push([face[0], face[i - 1], face[i]]);
  }
}

// An exposed side can also cross a crease in either of the adjacent cells.
function creaseFractions(cell, a, b) {
  const relief = cell?.relief || [];
  const cuts = [];
  for (let i = 0; i < relief.length; i++) {
    const f = relief[i];
    for (let j = i + 1; j < relief.length; j++) {
      const g = relief[j];
      const da = elevationAboveBase(f, a.u, a.v) - elevationAboveBase(g, a.u, a.v);
      const db = elevationAboveBase(f, b.u, b.v) - elevationAboveBase(g, b.u, b.v);
      if ((da > epsilon && db < -epsilon) || (da < -epsilon && db > epsilon)) cuts.push(da / (da - db));
    }
  }
  return cuts;
}

export function buildTerrainContours(map) {
  const features = map.terrain.features.filter((f) => ['height', 'slope', 'bridge', 'river'].includes(f.kind));
  const xs = divisions(map.width, features, 'x', 'width');
  const zs = divisions(map.depth, features, 'z', 'depth');
  const nodes = zs.flatMap((v) => xs.map((u) => ({ u, v, arms: [], ends: [] })));
  const nodeAt = (i, j) => nodes[j * xs.length + i];
  const cells = zs.slice(1).map((z, j) =>
    xs.slice(1).map((x, i) => makeCell(map, features, (xs[i] + x) / 2, (zs[j] + z) / 2)));
  const cellAt = (i, j) => cells[j]?.[i];
  const raw = [];
  const sides = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  for (let j = 0; j < cells.length; j++) {
    for (let i = 0; i < cells[j].length; i++) {
      const cell = cells[j][i];
      if (!cell) continue;
      const corners = [nodeAt(i, j), nodeAt(i, j + 1), nodeAt(i + 1, j + 1), nodeAt(i + 1, j)];
      cell.corners = corners;
      cell.ys = corners.map(({ u, v }) => height(cell, u, v));
      for (const [k, [di, dj]] of sides.entries()) {
        const l = (k + 1) % 4;
        const a = corners[k], b = corners[l];
        const other = cellAt(i + di, j + dj);
        const kind = other === undefined ? 'coast' : other === null ? 'river' : 'cliff';
        const ay = cell.ys[k], by = cell.ys[l];
        const al = other ? height(other, a.u, a.v) : map.terrain.seaLevel;
        const bl = other ? height(other, b.u, b.v) : map.terrain.seaLevel;
        if (ay <= al + epsilon && by <= bl + epsilon) {
          // A V in the opposite ground can expose the middle of this side.
          const exposed = creaseFractions(other, a, b).some((t) => {
            const u = a.u + t * (b.u - a.u), v = a.v + t * (b.v - a.v);
            return height(cell, u, v) > height(other, u, v) + epsilon;
          });
          if (!exposed) continue;
        }

        let bankWidth = Infinity;
        if (kind === 'river') {
          // Follow the union across all touching water records. Leave room
          // for the *opposite* bank on particularly narrow authored streams.
          let ix = i + di, iz = j + dj;
          let width = 0;
          while (cellAt(ix, iz) === null) {
            width += di ? xs[ix + 1] - xs[ix] : zs[iz + 1] - zs[iz];
            ix += di;
            iz += dj;
          }
          if (cellAt(ix, iz)) bankWidth = width * 0.32;
        }
        const du = Math.sign(b.u - a.u), dv = Math.sign(b.v - a.v);
        a.arms.push({ du, dv, kind });
        b.arms.push({ du: -du, dv: -dv, kind });
        raw.push({ k, cell, other, kind, bankWidth });
      }
    }
  }

  const { warp, turns } = contourCurves(nodes, features);
  // Only cells close to a bend need short segments. Opposite sides of a
  // patch have equal subdivisions and neighbours agree on each shared side.
  // This keeps long, thin authored strips well-conditioned.
  const counts = cells.map((row, j) => row.map((cell, i) => {
    const x0 = xs[i], x1 = xs[i + 1], z0 = zs[j], z1 = zs[j + 1];
    let step = Infinity;
    for (const { node, radius } of turns) {
      const d = Math.max(0, x0 - node.u, node.u - x1) + Math.max(0, z0 - node.v, node.v - z1);
      if (d <= radius + 0.25) step = Math.min(step, Math.max(0.12, radius / 5));
    }
    const chunks = (size) => Math.max(1, Math.min(16, 2 ** Math.ceil(Math.log2(size / step))));
    return { nx: chunks(x1 - x0), nz: chunks(z1 - z0) };
  }));
  // A detailed side can bow farther than a sliver of land is wide. Match
  // its subdivision through the sliver so both long sides follow the bend.
  for (let j = 0; j < counts.length; j++) {
    for (let i = 0; i < counts[j].length; i++) {
      const w = xs[i + 1] - xs[i], d = zs[j + 1] - zs[j];
      const count = counts[j][i];
      if (w < d / 2) count.nz = Math.max(count.nz, counts[j][i - 1]?.nz || 1, counts[j][i + 1]?.nz || 1);
      if (d < w / 2) count.nx = Math.max(count.nx, counts[j - 1]?.[i].nx || 1, counts[j + 1]?.[i].nx || 1);
    }
  }
  const samples = new Map(nodes.map((n) => [[n.u, n.v].join(), n]));
  function sample(u, v) {
    const key = [u, v].join();
    if (samples.has(key)) return samples.get(key);
    const p = { u, v, ends: [] };
    warp(p);
    samples.set(key, p);
    nodes.push(p);
    return p;
  }
  const axisPoint = (values, i, f) => f === 1 ? values[i + 1] : values[i] + (values[i + 1] - values[i]) * f;
  const top = [];
  // Boundary lists also feed the side walls; no independent resampling or
  // floating-point key matching is needed to attach a lip to its top.
  for (let j = 0; j < cells.length; j++) {
    for (let i = 0; i < cells[j].length; i++) {
      const cell = cells[j][i];
      if (!cell) continue;
      const { nx, nz } = counts[j][i];
      const sideCounts = [
        Math.max(nz, counts[j][i - 1]?.nz || 1), Math.max(nx, counts[j + 1]?.[i].nx || 1),
        Math.max(nz, counts[j][i + 1]?.nz || 1), Math.max(nx, counts[j - 1]?.[i].nx || 1),
      ];
      const at = (fx, fz) => sample(axisPoint(xs, i, fx), axisPoint(zs, j, fz));
      const vertex = (n) => point(n, height(cell, n.u, n.v));
      cell.sides = [[], [], [], []];
      for (let iz = 0; iz < nz; iz++) {
        for (let ix = 0; ix < nx; ix++) {
          const outside = [ix === 0, iz + 1 === nz, ix + 1 === nx, iz === 0];
          const ring = [];
          for (let k = 0; k < 4; k++) {
            const [x0, z0] = square[k], [x1, z1] = square[(k + 1) % 4];
            const div = outside[k] ? sideCounts[k] / (x0 === x1 ? nz : nx) : 1;
            for (let n = 0; n < div; n++) {
              const t = n / div;
              const node = at((ix + x0 + t * (x1 - x0)) / nx, (iz + z0 + t * (z1 - z0)) / nz);
              ring.push(vertex(node));
              if (outside[k]) cell.sides[k].push(node);
            }
          }
          if (ring.length === 4) {
            addTopTriangle(top, cell, [ring[0], ring[1], ring[2]]);
            addTopTriangle(top, cell, [ring[0], ring[2], ring[3]]);
          } else {
            const middle = vertex(at((ix + 0.5) / nx, (iz + 0.5) / nz));
            for (let k = 0; k < ring.length; k++) addTopTriangle(top, cell, [middle, ring[k], ring[(k + 1) % ring.length]]);
          }
        }
      }
      for (let k = 0; k < 4; k++) {
        const side = cell.sides[k];
        side.push(cell.corners[(k + 1) % 4]);
        // Subcells were visited in increasing X/Z even on decreasing sides.
        if (k === 2) side.sort((a, b) => b.v - a.v);
        if (k === 3) side.sort((a, b) => b.u - a.u);
      }
    }
  }
  // Arbitrarily close authored cuts can make a triangle thinner than the
  // bend of its neighbouring side. Reduce the shared deformation uniformly
  // until every triangle retains the winding of its authored patch.
  const folded = ([a, b, c]) => (b.z - a.z) * (c.x - a.x) <= (b.x - a.x) * (c.z - a.z);
  if (top.some(folded)) {
    const vertices = new Set([...nodes, ...top.flat()]);
    for (let pass = 0; pass < 12; pass++) {
      const factor = pass === 11 ? 0 : 0.5;
      for (const p of vertices) {
        p.x = p.u + (p.x - p.u) * factor;
        p.z = p.v + (p.z - p.v) * factor;
      }
      if (!top.some(folded)) break;
    }
  }
  const edges = [];
  function side(a, b, edge) {
    const { kind, bankWidth, cell, other } = edge;
    const ay = height(cell, a.u, a.v), by = height(cell, b.u, b.v);
    const al = other ? height(other, a.u, a.v) : map.terrain.seaLevel;
    const bl = other ? height(other, b.u, b.v) : map.terrain.seaLevel;
    if (ay <= al + epsilon && by <= bl + epsilon) return;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const nx = (a.z - b.z) / length, nz = (b.x - a.x) / length;
    const start = { ...point(a, ay), lower: al, nx, nz, bankWidth };
    const end = { ...point(b, by), lower: bl, nx, nz, bankWidth };
    // Two sloped patches can trade which side is higher partway along a
    // seam. Split their linear mesh edges at the shared elevation.
    if (ay < al - epsilon || by < bl - epsilon) {
      const t = (ay - al) / ((ay - al) - (by - bl));
      const cut = ay < al ? start : end;
      for (const k of ['x', 'y', 'z', 'u', 'v']) cut[k] = start[k] + t * (end[k] - start[k]);
      cut.lower = cut.y;
      cut.nx = cut.nz = 0;
    }
    if (ay >= al - epsilon) a.ends.push(start);
    if (by >= bl - epsilon) b.ends.push(end);
    edges.push({ kind, a: start, b: end });
  }
  for (const e of raw) {
    const path = e.cell.sides[e.k];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const cuts = [...creaseFractions(e.cell, a, b), ...creaseFractions(e.other, a, b)].sort((t, s) => t - s);
      let previous = a;
      for (const [j, t] of cuts.entries()) {
        if (j && t - cuts[j - 1] < epsilon) continue;
        const cut = sample(a.u + t * (b.u - a.u), a.v + t * (b.v - a.v));
        side(previous, cut, e);
        previous = cut;
      }
      side(previous, b, e);
    }
  }

  // A waterline/facet ring uses the same miter on either side of every join.
  // End offsets collapse at three-height junctions where there is no single
  // extrusion direction shared by all walls.
  for (const { ends } of nodes) {
    if (!ends.length) continue;
    const [a, b] = ends;
    let nx = 0, nz = 0;
    if (ends.length === 2 && Math.abs(a.y - b.y) < epsilon && Math.abs(a.lower - b.lower) < epsilon) {
      const scale = 1 + a.nx * b.nx + a.nz * b.nz;
      if (scale > 0.25) {
        nx = (a.nx + b.nx) / scale;
        nz = (a.nz + b.nz) / scale;
      }
    }
    for (const p of ends) Object.assign(p, { nx, nz });
  }
  // On an inside bend, adjacent miter rays meet at a finite distance. In
  // coordinates along the segment their initial separation is its length.
  // Bound the entire section (including foam) before the rays cross.
  for (const { a, b } of edges) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const convergence = (a.nx - b.nx) * dx + (a.nz - b.nz) * dz;
    if (convergence <= 0) continue;
    const safeWidth = 0.9 * (dx * dx + dz * dz) / convergence;
    a.bankWidth = Math.min(a.bankWidth, safeWidth);
    b.bankWidth = Math.min(b.bankWidth, safeWidth);
  }
  for (const { ends } of nodes) {
    if (ends.length < 2) continue;
    const width = Math.min(...ends.map((p) => p.bankWidth));
    for (const p of ends) p.bankWidth = width;
  }
  return { top, edges, xs, zs };
}
