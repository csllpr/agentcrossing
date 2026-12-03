import { COTTAGE_STEP } from '../content/plaza-paths.js';

export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

const strokes = {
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
    tree: 'tree',
    house: 'house',
    'flower-bed': 'flower',
    gardener: 'cat',
    'watering-can': 'can',
    player: 'people',
  })[id] || 'box';

// Draw in local X/Z metres with +Z down. The map applies the placement heading to the whole stamp.
export function stamp(assetId) {
  switch (assetId) {
    case 'house':
      return `<g stroke="#855845" stroke-width=".045" stroke-linejoin="round">
        <rect x="${COTTAGE_STEP.x - 0.84}" y="${COTTAGE_STEP.z - 0.23}" width="1.68" height=".46" rx=".06" fill="#ddd0ae"/>
        <rect x="${COTTAGE_STEP.x - 0.725}" y="1.64" width="1.45" height=".7" rx=".06" fill="#c8b499"/>
        <rect x="-2.48" y="-2.04" width="4.96" height="4.08" rx=".08" fill="#d88b68"/>
        <path d="M0-2.04H2.43Q2.48-2.04 2.48-1.99v3.98q0 .05-.05.05H0Z" fill="#c77a5e"/>
        <path d="M-1.65-2.03v4.06m.83-4.06v4.06M.82-2.03v4.06m.83-4.06v4.06" fill="none" opacity=".48"/>
        <path d="M0-2.08v4.16" stroke="#f1b18b" stroke-width=".14"/>
        <rect x=".975" y="-1.01" width=".71" height=".74" rx=".05" fill="#ead4ad"/>
        <rect x="1.12" y="-.855" width=".42" height=".43" rx=".03" fill="#8a6b5a"/>
      </g>`;
    case 'tree':
      return '<g stroke="#517e52" stroke-width=".05"><path d="M-.88-1.13c.15-.73 1.26-.78 1.65-.21.8-.06 1.21.58 1 1.18.54.71-.06 1.51-.73 1.51-.33.69-1.41.74-1.99.27-.91.01-1.5-.89-1.14-1.58-.33-.49.2-1.24 1.21-1.17Z" fill="#8bac76"/><path d="M-1.22.66c.42.34.82.09.92-.11.63.49 1.25.16 1.37-.25.28.13.53.08.7-.06" fill="none"/><circle cx="-.71" cy="-.26" r=".17" fill="#d69261"/><circle cx=".55" cy=".37" r=".17" fill="#d69261"/></g>';
    case 'flower-bed':
      return (
        '<rect x="-1.29" y="-.78" width="2.58" height="1.56" fill="#aa815e" stroke="#805e47" stroke-width=".06" rx=".2"/>' +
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
      return `<g>
        <path d="M.06-.18Q.4-.72.14-.81" fill="none" stroke="#a97452" stroke-width=".12" stroke-linecap="round"/>
        <ellipse cy="-.07" rx=".41" ry=".33" fill="#658e6e"/>
        <path d="M-.42-.1l-.06-.38.31.17q.17-.05.34 0l.31-.17-.06.38a.43.39 0 1 1-.84 0Z" fill="#d39a6c" stroke="#80583c" stroke-width=".045"/>
        <path d="M-.17.21q.17-.1.34 0-.05.17-.17.18-.12-.01-.17-.18" fill="#f8e2bc"/>
        <circle cx="-.18" cy=".12" r=".045" fill="#4b4640"/><circle cx=".18" cy=".12" r=".045" fill="#4b4640"/>
        <circle cy=".27" r=".047" fill="#80583c"/>
      </g>`;
    case 'player':
      return `<g>
        <ellipse cy="-.07" rx=".39" ry=".29" fill="#667e89"/>
        <ellipse cy=".08" rx=".31" ry=".28" fill="#dfae88"/>
        <circle cy=".35" r=".045" fill="#ba856a"/>
        <ellipse cy="-.05" rx=".4" ry=".31" fill="#c59b66"/>
        <ellipse cy="-.08" rx=".30" ry=".23" fill="#dfbb82"/>
      </g>`;
    default:
      return '<rect x="-.4" y="-.4" width=".8" height=".8" rx=".1" fill="#b8ac88"/>';
  }
}
