export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const strokes = {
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
    tree: 'tree',
    house: 'house',
    'flower-bed': 'flower',
    gardener: 'cat',
    'watering-can': 'can',
    player: 'people',
  })[id] || 'box';

export function stamp(assetId) {
  switch (assetId) {
    case 'house':
      return '<g stroke="#855845" stroke-width=".055"><rect x="-2.26" y="-1.87" width="4.52" height="3.6" rx=".16" fill="#ead5a8"/><path d="m-2.48-1.91 4.96 0v3.05h-4.96z" fill="#d88b68"/><path d="m-2.48-.43.58-1.48h3.8l.58 1.48-2.48.32z" fill="#e8a080"/><path d="m-2.48-.43 2.48.32 2.48-.32m-4.7 1.15 4.44 0M-2.12.38h4.24" fill="none"/><rect x="-.48" y="1.15" width=".96" height=".52" fill="#9f7352"/><rect x="1.16" y="-1.94" width=".48" height=".68" fill="#ac7961"/></g>';
    case 'tree':
      return '<g stroke="#517e52" stroke-width=".05"><path d="M-.55 1.3h1.1l-.25.39h-.6z" fill="#916b44"/><path d="M-.88-1.13c.15-.73 1.26-.78 1.65-.21.8-.06 1.21.58 1 1.18.54.71-.06 1.51-.73 1.51-.33.69-1.41.74-1.99.27-.91.01-1.5-.89-1.14-1.58-.33-.49.2-1.24 1.21-1.17Z" fill="#8bac76"/><path d="M-1.22.66c.42.34.82.09.92-.11.63.49 1.25.16 1.37-.25.28.13.53.08.7-.06" fill="none"/><circle cx="-.71" cy="-.26" r=".17" fill="#d69261"/><circle cx=".55" cy=".37" r=".17" fill="#d69261"/></g>';
    case 'flower-bed':
      return (
        '<rect x="-1.35" y="-.88" width="2.7" height="1.76" fill="#aa815e" stroke="#805e47" stroke-width=".06" rx=".2"/>' +
        [-0.8, 0, 0.8]
          .flatMap((x, i) =>
            [-0.41, 0.36].map(
              (z, j) =>
                '<g transform="translate(' +
                x +
                ' ' +
                z +
                ')"><path d="M0 .2q-.3-.1-.28-.26.28 0 .28.13.06-.28.29-.28 0 .28-.29.41" fill="#657e48"/><path d="M0-.16c-.21-.23-.43.07-.21.18-.08.2.16.28.24.1.18.12.33-.1.15-.2.08-.22-.14-.29-.18-.08Z" fill="' +
                ['#ffd99a', '#e6a698', '#f6eac2'][(i + j) % 3] +
                '"/></g>',
            ),
          )
          .join('')
      );
    case 'gardener':
      return '<circle cy=".15" r=".57" fill="#457567"/><path d="m-.52-.18-.04-.63.38.2q.18-.1.37 0l.35-.24-.02.72a.53.45 0 1 1-1.04-.05" fill="#c58e65" stroke="#80583c" stroke-width=".065"/><circle cx="-.21" cy="-.12" r=".05" fill="#4b4640"/><circle cx=".18" cy="-.12" r=".05" fill="#4b4640"/>';
    case 'player':
      return '<circle cy=".1" r=".44" fill="#667e89"/><circle cy="-.14" r=".31" fill="#ac896d"/>';
    default:
      return '<rect x="-.4" y="-.4" width=".8" height=".8" rx=".1" fill="#b8ac88"/>';
  }
}
