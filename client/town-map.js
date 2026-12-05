import { stamp } from './overhead-models.js';
import { plazaPaths } from '../content/plaza-paths.js';
import { oceanFill, overheadShore } from './overhead-shore.js';

const ACRE = 16;
function svgNode(tag, attrs, parent, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  if (text != null) el.textContent = text;
  parent.append(el);
  return el;
}
function letter(i) {
  return String.fromCharCode(65 + i);
}
function acre(map, p) {
  const index = (n, size) =>
    Math.max(0, Math.min(Math.ceil(size / ACRE) - 1, Math.floor((n + size / 2) / ACRE)));
  return letter(index(p.z, map.depth)) + (1 + index(p.x, map.width));
}

function drawAtlas(svg, map, assets) {
  const w = map.width / 2,
    d = map.depth / 2;
  svg.setAttribute('viewBox', [-w - 5, -d - 5, map.width + 10, map.depth + 10].join(' '));
  const rect = (p, fill, attrs = {}) =>
    svgNode(
      'rect',
      { x: p.x - p.width / 2, y: p.z - p.depth / 2, width: p.width, height: p.depth, fill, ...attrs },
      svg,
    );
  if (map.terrain) rect({ x: 0, z: 0, width: map.width + 10, depth: map.depth + 10 }, oceanFill);
  rect({ x: 0, z: 0, width: map.width, depth: map.depth }, '#c7dab1',
    map.terrain ? {} : { stroke: '#ead5aa', 'stroke-width': 1.8 });
  const shore = overheadShore(map);
  const colors = {
    height: '#92af81',
    slope: '#aac399',
    road: '#e7d5ad',
    river: oceanFill,
    bridge: '#b78b61',
  };
  for (const kind of ['height', 'slope', 'road', 'river', 'bridge']) {
    if (kind === 'road') svg.insertAdjacentHTML('beforeend', shore.sand);
    for (const f of map.terrain?.features || []) {
      if (f.kind !== kind) continue;
      rect(
        f,
        f.surface === 'stone' ? '#d3c6ab' : colors[kind],
        kind === 'height' ? { stroke: '#7e9e71', 'stroke-width': 0.27 } : {},
      );
      if (kind === 'bridge' || kind === 'slope') {
        const eastWest = kind === 'bridge' ? f.width >= f.depth : ['west', 'east'].includes(f.uphill);
        const along = eastWest ? f.width : f.depth,
          across = eastWest ? f.depth : f.width;
        const detail = svgNode(
          'g',
          {
            transform: 'translate(' + f.x + ' ' + f.z + ') rotate(' + (eastWest ? 0 : 90) + ')',
            stroke: kind === 'bridge' ? '#886c4f' : '#839c73',
            'stroke-width': 0.14,
          },
          svg,
        );
        const count = Math.min(18, Math.max(3, Math.round(along / (kind === 'bridge' ? 0.65 : 1.2))));
        for (let i = 1; i < count; i++) {
          const x = along * (i / count - 0.5);
          svgNode('line', { x1: x, x2: x, y1: -across * 0.45, y2: across * 0.45 }, detail);
        }
      }
    }
  }
  for (const path of plazaPaths(map, assets).filter((p) => !p.id)) {
    svgNode(
      'polyline',
      {
        points: path.points.map((v) => v.join(',')).join(' '),
        fill: 'none',
        stroke: colors.road,
        'stroke-width': path.width,
      },
      svg,
    );
  }
  svg.insertAdjacentHTML('beforeend', shore.water);
  const marks = map.placements.map((p) => {
    const asset = assets.find((a) => a.id === p.assetId);
    const mark = svgNode(
      'g',
      { transform: 'translate(' + p.x + ' ' + p.z + ') rotate(' + -p.rotation + ')' },
      svg,
    );
    return { mark, asset, p };
  });
  const grid = {
    stroke: '#587c6d',
    'stroke-opacity': 0.28,
    'stroke-width': 0.12,
    'stroke-dasharray': '.55 .45',
  };
  const font = { 'font-size': 1.9, 'font-weight': 650, fill: '#385f57', 'text-anchor': 'middle' };
  for (let n = 0; n < Math.ceil(map.width / ACRE); n++) {
    const x = -w + n * ACRE;
    svgNode('text', { ...font, x: Math.min(w - 1, x + ACRE / 2), y: -d - 1.45 }, svg, n + 1);
    if (n) svgNode('line', { ...grid, x1: x, x2: x, y1: -d, y2: d }, svg);
  }
  for (let n = 0; n < Math.ceil(map.depth / ACRE); n++) {
    const z = -d + n * ACRE;
    svgNode('text', { ...font, x: -w - 2.5, y: Math.min(d - 1, z + ACRE / 2) + 0.6 }, svg, letter(n));
    if (n) svgNode('line', { ...grid, y1: z, y2: z, x1: -w, x2: w }, svg);
  }
  return () => {
    for (const { mark, asset, p } of marks) mark.innerHTML = stamp(asset ?? p.assetId, p.appearance);
  };
}

export function mountTownMap(root, ui, project, map, world, onStart, onOpen) {
  const starts = map.testStarts || [];
  const openButton = document.createElement('button');
  openButton.className = 'town-map-button';
  openButton.setAttribute('aria-label', 'Town map');
  openButton.setAttribute('aria-haspopup', 'dialog');
  openButton.title = 'Town map (M)';
  openButton.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m3 5 6-2 6 2 6-2v15l-6 3-6-3-6 2zm6-2v15m6-13v16"/></svg><span>Town map</span>';
  ui.querySelector('.hud-actions').prepend(openButton);
  const dialog = document.createElement('dialog');
  dialog.className = 'town-atlas';
  dialog.setAttribute('aria-labelledby', 'town-atlas-title');
  dialog.innerHTML =
    '<header><div><small>Town map</small><h2 id="town-atlas-title"></h2></div><button class="atlas-close" aria-label="Close map">×</button></header><div class="atlas-body"><div class="atlas-plot"><svg aria-label="Overhead town map"></svg><div class="atlas-legend"><span><b></b>You</span><span><i></i>District</span><span><em></em>Resident</span></div></div><section><h3>Test starts</h3><div class="atlas-stops"></div><button class="atlas-launch">Restart here</button></section></div><footer></footer>';
  root.append(dialog);
  dialog.querySelector('h2').textContent = map.name;
  const plot = dialog.querySelector('.atlas-plot svg'),
    list = dialog.querySelector('.atlas-stops'),
    launch = dialog.querySelector('.atlas-launch');
  const updatePlacements = drawAtlas(plot, map, project.assets);
  const pins = [],
    buttons = [];
  let selected;
  function select(i) {
    selected = i;
    pins.forEach((p, j) => p.classList.toggle('chosen', i === j));
    buttons.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
    launch.textContent = 'Restart at ' + starts[i].name;
  }
  starts.forEach((s, i) => {
    const pin = svgNode(
      'g',
      { class: 'atlas-pin', transform: 'translate(' + s.x + ' ' + s.z + ')', 'data-start': s.id },
      plot,
    );
    svgNode('title', {}, pin, s.name);
    svgNode('circle', { r: 2 }, pin);
    svgNode('text', { y: 0.73, 'text-anchor': 'middle', 'font-size': 2.05 }, pin, i + 1);
    pin.onclick = () => select(i);
    pins.push(pin);
    const button = document.createElement('button');
    button.dataset.start = s.id;
    const number = document.createElement('b'),
      name = document.createElement('span'),
      location = document.createElement('small');
    number.textContent = i + 1;
    name.textContent = s.name;
    location.textContent = acre(map, s);
    button.append(number, name, location);
    list.append(button);
    button.onclick = () => select(i);
    buttons.push(button);
  });
  const locals = world.residents.map((resident) => {
    const name = project.characters.find((c) => c.id === resident.characterId)?.name || resident.id;
    const marker = svgNode('g', { 'pointer-events': 'none' }, plot);
    svgNode('circle', { r: 0.75, fill: '#935a6e', stroke: '#fff5da', 'stroke-width': 0.2 }, marker);
    svgNode(
      'text',
      {
        x: 1.05,
        y: -0.75,
        'font-size': 1.65,
        'font-weight': 650,
        fill: '#613b49',
        stroke: '#fbf6dc',
        'stroke-width': 0.55,
        'paint-order': 'stroke',
      },
      marker,
      name,
    );
    return { resident, marker };
  });
  const you = svgNode(
    'path',
    {
      d: 'M0 1.5l-1.12-2.4L0-.52l1.12-.38Z',
      fill: '#b45a3f',
      stroke: '#fff8df',
      'stroke-width': 0.32,
      'pointer-events': 'none',
    },
    plot,
  );
  if (!starts.length) {
    list.textContent = onStart
      ? 'Add a test start in Backstage to launch from a district.'
      : 'No named districts.';
    launch.disabled = true;
  }
  if (!onStart) {
    launch.hidden = true;
    dialog.querySelector('.atlas-body section h3').textContent = 'Town districts';
  }
  launch.onclick = () => {
    dialog.close();
    onStart(starts[selected].id);
  };
  dialog.querySelector('.atlas-close').onclick = () => dialog.close();
  function show() {
    onOpen();
    updatePlacements();
    const p = world.player;
    for (const { resident, marker } of locals)
      marker.setAttribute('transform', 'translate(' + resident.x + ' ' + resident.z + ')');
    you.setAttribute('transform', 'translate(' + p.x + ' ' + p.z + ') rotate(' + -p.rotation + ')');
    if (starts.length) {
      const nearest = starts.reduce((a, b) =>
        Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b,
      );
      select(starts.indexOf(nearest));
    }
    dialog.querySelector('footer').textContent =
      map.width + ' × ' + map.depth + ' m  ·  16 m grid  ·  You are in ' + acre(map, p);
    dialog.showModal();
  }
  openButton.onclick = show;
  return { dialog, show };
}
