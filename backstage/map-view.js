import { esc } from './symbols.js';
import { stamp } from '../client/overhead-models.js';
import { oceanFill, overheadShore } from '../client/overhead-shore.js';
import { drawFeature, surveyMarks, terrainDefs, OCEAN } from './terrain.js';
import { WATER_RANGE } from '../sim/spatial.js';
import { plazaPaths } from '../content/plaza-paths.js';

export const PLAYER = '@player';
const rounded = (n) => Math.round(n * 10) / 10;

export function mapViewport(map, view) {
  const { zoom = 1, cx = 0, cz = 0 } = view;
  const w = (map.width + 4) / zoom,
    h = (map.depth + 4) / zoom;
  return [cx - w / 2, cz - h / 2, w, h].join(' ');
}

export function drawMap(map, project, selectedId, view) {
  const { overlays } = view;
  const assetOf = (id) => project.assets.find((a) => a.id === id);
  const links = overlays.targets
    ? map.spawns
        .map((s) => {
          const t = map.placements.find((p) => p.id === (s.assignment?.targetId ?? s.targetId));
          return t
            ? '<path d="M' +
                s.x +
                ' ' +
                s.z +
                ' L' +
                t.x +
                ' ' +
                t.z +
                '" fill="none" stroke="#947143" stroke-width=".07" stroke-dasharray=".17 .2"/>'
            : '';
        })
        .join('')
    : '';
  const markers = [];
  function add(p, assetId, label, isSpawn = false, isPlayer = false, appearance = p.appearance) {
    if ((isSpawn || isPlayer) && !overlays.spawns) return;
    const asset = assetOf(assetId);
    const [w, d] = asset?.footprint || [1, 1];
    const id = isPlayer ? PLAYER : p.id;
    const picked = selectedId === id;
    const rot = 'rotate(' + -p.rotation + ')';
    const halo = picked
      ? '<rect x="' +
        (-w / 2 - 0.19) +
        '" y="' +
        (-d / 2 - 0.19) +
        '" width="' +
        (w + 0.38) +
        '" height="' +
        (d + 0.38) +
        '" rx=".14" fill="none" stroke="#1c6351" stroke-width=".09" stroke-dasharray=".25 .1"/>'
      : '';
    const footprint = overlays.footprints
      ? '<rect x="' +
        -w / 2 +
        '" y="' +
        -d / 2 +
        '" width="' +
        w +
        '" height="' +
        d +
        '" fill="#416c5920" stroke="#4e785b" stroke-width=".047"/>'
      : '';
    // The rounded border is the simulation's allowed distance from the oriented bed.
    const targetZone =
      overlays.targets && map.spawns.some((s) => (s.assignment?.targetId ?? s.targetId) === p.id)
        ? '<rect x="' +
          (-w / 2 - WATER_RANGE) +
          '" y="' +
          (-d / 2 - WATER_RANGE) +
          '" width="' +
          (w + 2 * WATER_RANGE) +
          '" height="' +
          (d + 2 * WATER_RANGE) +
          '" rx="' +
          WATER_RANGE +
          '" fill="#ac946516" stroke="#a58f6e" stroke-width=".05" stroke-dasharray=".12 .13"/>'
        : '';
    const facing = overlays.facing
      ? '<path d="m0 0v' +
        (d / 2 + 0.65) +
        'm-.15-.25.15.25.15-.25" fill="none" stroke="#355c50" stroke-width=".075"/>'
      : '';
    const tag =
      isSpawn || picked
        ? '<g class="bs-tag" transform="translate(0 ' +
          (Math.max(d / 2, 0.6) + 0.62) +
          ')"><rect x="' +
          -Math.max(1.5, label.length * 0.24 + 0.4) / 2 +
          '" y="-.33" width="' +
          Math.max(1.5, label.length * 0.24 + 0.4) +
          '" height=".62" rx=".12" fill="' +
          (picked ? '#295344' : '#faf7ed') +
          '"/><text text-anchor="middle" dominant-baseline="middle" font-size=".37" font-weight="650" fill="' +
          (picked ? '#fff' : '#355b49') +
          '">' +
          esc(label) +
          '</text></g>'
        : '';
    markers.push({
      z: p.z,
      html:
        '<g ' +
        'data-marker="' + esc(id) + '"' +
        ' aria-label="' +
        esc(label) +
        '" transform="translate(' +
        p.x +
        ' ' +
        p.z +
        ')"><title>' +
        esc(label) +
        '</title><g transform="' +
        rot +
        '">' +
        targetZone +
        (isSpawn || isPlayer
          ? '<circle r=".8" fill="none" stroke="#5c866e" stroke-width=".08" stroke-dasharray=".12 .1"/>'
          : '') +
        stamp(asset ?? assetId, appearance) +
        footprint +
        halo +
        facing +
        '</g>' +
        tag +
        '</g>',
    });
  }
  for (const p of map.placements) add(p, p.assetId, assetOf(p.assetId)?.name || p.id);
  add(map.player, map.player.assetId, 'Player', false, true);
  for (const s of map.spawns) {
    const c = project.characters.find((c) => c.id === s.characterId);
    add(s, c?.appearanceAssetId || 'gardener', c?.name || s.id, true, false, { ...c?.appearance, ...s.appearance });
  }
  const bounds = `x="${-map.width / 2}" y="${-map.depth / 2}" width="${map.width}" height="${map.depth}"`;
  const terrain = map.terrain;
  const shore = overheadShore(map);
  const features = Array.isArray(terrain?.features) ? terrain.features.filter((f) => f?.id) : [];
  const layer = (kind) =>
    features
      .filter((f) => f.kind === kind)
      .map((f) => drawFeature(f))
      .join('');
  const paths = plazaPaths(map, project.assets)
    .filter((path) => !terrain || !path.id)
    .map(({ width, points }) => {
      const vertices = points.map(([x, z]) => x + ',' + z).join(' ');
      return `<polyline points="${vertices}" stroke-width="${width}"/>`;
    })
    .join('');
  const picked = features.find((f) => f.id === selectedId);
  const outline =
    picked && picked.width > 0 && picked.depth > 0
      ? `<rect x="${picked.x - picked.width / 2}" y="${picked.z - picked.depth / 2}" width="${picked.width}" height="${picked.depth}"
      fill="none" stroke="#235e4c" stroke-width=".12" stroke-dasharray=".28 .14" pointer-events="none"/>`
      : '';
  const coast = terrain
    ? `
    <g data-marker="${OCEAN}" aria-label="Ocean"><title>Ocean</title>
      <rect x="-100%" y="-100%" width="300%" height="300%" fill="${oceanFill}"/>
      <rect x="-100%" y="-100%" width="300%" height="300%" fill="url(#bs-waves)"/>
      ${selectedId === OCEAN ? `<rect ${bounds} fill="none" stroke="#467e81" stroke-width=".3"/>` : ''}
    </g>`
    : '';
  return (
    '<defs><pattern id="bs-grid" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M1 0H0V1" fill="none" stroke="#8ca383" stroke-width=".034"/></pattern><pattern id="bs-grass" width="3.7" height="2.3" patternUnits="userSpaceOnUse"><path d="m.33 1-.09-.15m.09.15.06-.19m2.14.85.05-.13" fill="none" stroke="#a6b98f" stroke-width=".043"/></pattern>' +
    `${terrainDefs}<clipPath id="bs-terrain"><rect ${bounds}/></clipPath></defs>` +
    coast +
    `<rect ${bounds} fill="#dbe3be"/><rect ${bounds} fill="url(#bs-grass)"/>` +
    '<g clip-path="url(#bs-terrain)">' +
    layer('height') +
    layer('slope') +
    shore.sand +
    layer('road') +
    `<g fill="none" stroke="#e5cb99" stroke-linecap="round" stroke-linejoin="round" pointer-events="none">${paths}</g>` +
    shore.water +
    features
      .filter((f) => f !== picked)
      .map((f) => surveyMarks(f, terrain))
      .join('') +
    layer('river') +
    layer('bridge') +
    '</g>' +
    `<rect ${bounds} fill="url(#bs-grid)" stroke="#7d9b78" stroke-width=".08" pointer-events="none"/>` +
    links +
    markers
      .sort((a, b) => a.z - b.z)
      .map((m) => m.html)
      .join('') +
    (map.testStarts || [])
      .map((start, i) => {
        const picked = start.id === selectedId;
        return (
          '<g data-marker="' +
          esc(start.id) +
          '" aria-label="' +
          esc(start.name) +
          '" transform="translate(' +
          start.x +
          ' ' +
          start.z +
          ')"><title>' +
          esc(start.name) +
          '</title><circle r="1.03" fill="' +
          (picked ? '#345a48' : '#fff8db') +
          '" stroke="#476e58" stroke-width=".14"/><text text-anchor="middle" y=".42" font-size="1.2" font-weight="700" fill="' +
          (picked ? 'white' : '#345a48') +
          '">' +
          (i + 1) +
          '</text></g>'
        );
      })
      .join('') +
    outline +
    (picked ? surveyMarks(picked, terrain) : '')
  );
}

// Use SVG's actual transform so letterboxing and browser zoom do not change picking.
function worldPoint(svg, e) {
  return new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
}

export function wireMap(svg, { view, map, project, select, move, redraw }) {
  let drag;
  function panZoom() {
    svg.setAttribute('viewBox', mapViewport(map, view));
  }
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    const marker = e.target.closest('[data-marker]');
    const start = worldPoint(svg, e);
    const outside = Math.abs(start.x) > map.width / 2 || Math.abs(start.y) > map.depth / 2;
    const id = marker?.dataset.marker ?? (map.terrain && outside ? OCEAN : undefined);
    const preview = structuredClone(map);
    const previewObject = id === PLAYER ? preview.player : [
      ...preview.placements,
      ...preview.spawns,
      ...(preview.testStarts || []),
      ...(preview.terrain?.features || []),
    ].find((p) => p.id === id);
    const object = previewObject && {
      x: previewObject.x,
      z: previewObject.z,
      width: previewObject.width,
      depth: previewObject.depth,
    };
    const pan = view.tool === 'pan' || e.button === 1 || !object;
    drag = {
      pan,
      id,
      object,
      preview,
      previewObject,
      start,
      cx: view.cx,
      cz: view.cz,
      x: e.clientX,
      y: e.clientY,
      pointer: e.pointerId,
      inv: svg.getScreenCTM().inverse(),
    };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(drag.inv);
    const dx = p.x - drag.start.x,
      dz = p.y - drag.start.y;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3 && !drag.moved) return;
    drag.moved = true;
    if (drag.pan) {
      view.cx = drag.cx - dx;
      view.cz = drag.cz - dz;
      panZoom();
      return;
    }
    const snap = (n, size, extent = 0) => {
      const limit = Math.max(0, (size - extent) / 2);
      return Math.max(-limit, Math.min(limit, rounded(n)));
    };
    drag.to = {
      x: snap(drag.object.x + dx, map.width, drag.object.width),
      z: snap(drag.object.z + dz, map.depth, drag.object.depth),
    };
    Object.assign(drag.previewObject, drag.to);
    svg.innerHTML = drawMap(drag.preview, project, drag.id, view);
  });
  svg.addEventListener('pointercancel', () => {
    drag = null;
    redraw();
  });
  svg.addEventListener('pointerup', (e) => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const done = drag;
    drag = null;
    if (done.to) move(done.id, done.to);
    else if (
      done.id &&
      !done.moved &&
      (!done.pan || (done.id === OCEAN && view.tool !== 'pan' && e.button === 0))
    )
      select(done.id);
  });
  svg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const before = worldPoint(svg, e);
      view.zoom = Math.max(0.5, Math.min(5, view.zoom * Math.exp(-e.deltaY * 0.003)));
      panZoom();
      const after = worldPoint(svg, e);
      view.cx += before.x - after.x;
      view.cz += before.y - after.y;
      panZoom();
      svg.closest('.bs-stage').querySelector('.bs-zoom').textContent = Math.round(view.zoom * 100) + '%';
    },
    { passive: false },
  );
}
