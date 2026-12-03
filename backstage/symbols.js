export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const strokes = {
  hall: '<path d="M3 21h18M5 19V9l7-4 7 4v10m-11 0v-6h3v6m3-6h2v3m-3-8a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 0 1 2.8 0M12 5V2"/>',
  stall:
    '<path d="m3 9 2-6h14l2 6M3 9v2q2 3 4 0 2 3 5 0 2 3 5 0 2 3 4 0V9Zm2 4v8h14v-8M4 16h16M9 4l-.7 5M15 4l.7 5"/>',
  bench: '<path d="M3 5h18v6H3zM2 14h20v3H2zm3 3-1 4m15-4 1 4M6 11v3m12-3v3"/>',
  post: '<path d="M11 2h2v3m0 5v3m0 4v5h-2v-5m0-4v-3M5 5h12l3 2.5-3 2.5H5zm14 8H7l-3 2 3 2h12z"/>',
  height: '<path d="M2 17h5l3-7h8l3 7M2 20h20m-12-7h6"/>',
  slope: '<path d="M2 19h20L20 6zM5 13l8-6m-5 0h5v5"/>',
  road: '<path d="m8 3-5 18m13-18 5 18M12 3v3m0 4v3m0 4v4"/>',
  river: '<path d="M7 2c8 6-5 9-1 13s5 4 5 7m2-20c8 6-5 9-1 13s5 4 5 7"/>',
  ocean: '<path d="M2 8q2.6 3 5 0t5 0 5 0 5 0M2 13q2.6 3 5 0t5 0 5 0 5 0M2 18q2.6 3 5 0t5 0 5 0 5 0"/>',
  bridge: '<path d="M2 15h20M4 19V6m16 13V6M4 8q8 6 16 0M9 11v4m6-4v4"/>',
  map: '<path d="m3 5 6-2 6 2 6-2v15l-6 3-6-3-6 2zM9 3v15m6-13v16"/>',
  people:
    '<circle cx="10" cy="8" r="3.2"/><path d="M3 20v-2a7 7 0 0 1 14 0v2M17 6a3 3 0 0 1 0 6m1 2a5 5 0 0 1 3 5"/>',
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7zm0 10 9-5M3 7l9 5v10"/>',
  tree: '<path d="m12 2 6 7h-3l5 6h-5l3 3H6l3-3H4l5-6H6zM12 18v4"/>',
  house: '<path d="m2 11 10-8 10 8M5 9v12h14V9m-9 12v-7h4v7"/>',
  flower:
    '<path d="M12 14c-2 4-7 1-5-2-5-1-3-6 1-5 0-5 6-5 7 0 4-2 7 3 3 5 2 4-4 7-6 2zm0 0v8m0-3 4-2"/><circle cx="12" cy="10" r="1.5"/>',
  cat: '<path d="m4 5 5 3a13 13 0 0 1 6 0l5-3v9c0 7-16 7-16 0z"/><path d="M8 13h.1M16 13h.1m-5 2 1 1 1-1"/>',
  can: '<path d="M8 9h9v11H8zM17 11c7-8 8 7 0 6M8 13l-5-3 5 9M9 9c0-6 7-6 7 0"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  confirm: '<path d="m4 12 5 5L20 6"/>',
  save: '<path d="M4 3h13l4 4v14H3V3zm3 0v7h9V3M7 21v-7h10v7"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
  point: '<path d="m5 3 13 10-6 1-3 7z"/>',
  hand: '<path d="M4 12c0-2 2-2 4 1V6c0-2 3-2 3 0v5-7c0-2 3-2 3 0v7-6c0-2 3-2 3 0v7-4c0-2 3-2 3 0v7c0 8-9 10-13 3z"/>',
  fit: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/>',
  undo: '<path d="m8 3-5 5 5 5M4 8h9c9 0 9 12 0 12H8"/>',
  redo: '<path d="m16 3 5 5-5 5m4-5h-9c-9 0-9 12 0 12h5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  link: '<path d="m10 8 2-2c6-6 12 1 6 6l-2 2m-2 2-2 2c-6 6-12-1-6-6l2-2m1 5 6-6"/>',
  trash: '<path d="M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
};
export function icon(name, size = 16) {
  return (
    '<svg class="bs-icon" aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' +
    (strokes[name] || strokes.box) +
    '</svg>'
  );
}
export const glyph = (id) =>
  ({
    'town-hall': 'hall',
    'market-stall': 'stall',
    'park-bench': 'bench',
    waypost: 'post',
    'pine-tree': 'tree',
    'june-appearance': 'cat',
    'ellis-appearance': 'cat',
    'sage-cottage': 'house',
    'blue-cottage': 'house',
    tree: 'tree',
    house: 'house',
    'flower-bed': 'flower',
    gardener: 'cat',
    'watering-can': 'can',
    player: 'people',
  })[id] || 'box';
