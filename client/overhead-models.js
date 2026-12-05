import { COTTAGE_STEP } from '../content/plaza-paths.js';
import { appearanceColor, appearanceModel, resolveAppearance } from '../content/appearance.js';

function hatStamp(look) {
  const color = appearanceColor(look.hatColor);
  if (look.headwear === 'brim')
    return `<ellipse cy="-.05" rx=".4" ry=".31" fill="${color ?? '#c59b66'}"/>
      <ellipse cy="-.08" rx=".30" ry=".23" fill="${color ?? '#dfbb82'}" stroke="#856746" stroke-width=".025"/>`;
  if (look.headwear === 'beanie')
    return `<ellipse cy="-.08" rx=".32" ry=".27" fill="${color ?? '#c59b66'}"/>
      <circle cy="-.13" r=".09" fill="#f1e4cb"/>`;
  return '';
}

// Draw in local X/Z metres with +Z down. The map applies the placement heading to the whole stamp.
export function stamp(asset, appearance) {
  const record = typeof asset === 'string' ? { id: asset } : asset;
  const model = appearanceModel(record);
  const look = resolveAppearance(model, record?.appearance, appearance);
  const dye = appearanceColor(look.dyeColor);
  const source = record?.source?.split('/').pop()?.replace(/\.json$/, '') ?? record?.id;
  switch (model ?? source) {
    case 'townHall':
    case 'town-hall':
      return `<g stroke="#486d64" stroke-width=".075" stroke-linejoin="round">
        <rect x="-1.04" y="1.66" width="2.08" height=".72" rx=".05" fill="#d5c8ab"/>
        <rect x="-3.58" y="-2.36" width="7.16" height="3.96" rx=".08" fill="#84a69a"/>
        <path d="M-3.55 1.57-2.14-.38h4.28l1.41 1.95z" fill="#638a7d"/>
        <path d="m-3.55-2.36 1.41 1.98m4.28 0 1.41-1.98" fill="none"/>
        <rect x="-1.13" y="1.04" width="2.26" height="1.21" fill="#7b9d8f"/>
        <rect x="-.90" y="-1.28" width="1.8" height="1.8" fill="#55847b"/>
        <path d="m-.89-1.27.89.89.89-.89m0 1.78-.89-.89-.89.89" fill="none"/>
        <circle cy="-.38" r=".13" fill="#d7b474"/>
      </g>`;
    case 'marketStall':
      return `<g stroke="#a76e57" stroke-width=".045">
        <rect x="-1.5" y="-1" width="3" height="2" rx=".04" fill="#f4ddad"/>
        <path d="M-1.29-.97V1m.86-1.97V1m.86-1.97V1m.86-1.97V1" stroke="${dye ?? '#d78974'}" stroke-width=".43"/>
        <path d="M-1.5.91h3" fill="none"/>
      </g>`;
    case 'parkBench':
      return `<g stroke="#886c52" stroke-width=".05">
        <rect x="-.9" y="-.34" width="1.8" height=".11" fill="${dye ?? '#af8159'}"/>
        <rect x="-.89" y="-.18" width="1.78" height=".52" rx=".04" fill="${dye ?? '#cba77c'}"/>
        <path d="M-.88-.01H.88m-1.76.18H.88" fill="none"/>
      </g>`;
    case 'pineTree':
    case 'pine-tree':
      return `<g stroke="#4a725b" stroke-width=".045">
        <path d="m0-1.49.4.45.57-.05.15.54.45.29-.18.52.22.55-.58.18-.26.48-.54-.15-.48.27-.35-.45-.58-.04.05-.55-.36-.42.45-.33.02-.57.56-.13Z" fill="#70957c"/>
        <path d="m0-.99.34.3.36-.04.09.35.25.17-.1.29.15.35-.4.17-.13.25-.33-.06-.28.18-.23-.22-.38-.06.01-.33-.21-.25.27-.2.02-.34.32-.08Z" fill="#8aa38a"/>
      </g>`;
    case 'waypost':
      return `<g stroke="#8a7759" stroke-width=".05"><circle r=".15" fill="#a17c58"/><path d="M-.5.06h.72L.49.1l-.27.12H-.5Z" fill="${dye ?? '#79a096'}"/><path d="M.45.2h-.66l-.25.07.25.12h.66Z" fill="${dye ?? '#dfbd83'}"/></g>`;
    case 'can':
      return `<g stroke="#4b7878" stroke-width=".04"><circle cx="-.22" r=".16" fill="none"/><path d="M.05.12.54-.09.51-.17.05-.02Z" fill="${dye ?? '#55aaa9'}"/><ellipse rx=".25" ry=".23" fill="${dye ?? '#55aaa9'}"/><ellipse rx=".17" ry=".15" fill="#377d84"/></g>`;
    case 'cottage': {
      const tint = appearanceColor(look.roofColor);
      const roof =
        source === 'sage-cottage'
          ? ['#86a184', '#719779', '#a6bc97']
          : source === 'blue-cottage'
            ? ['#799cad', '#66899d', '#a5bec9']
            : ['#d88b68', '#c77a5e', '#f1b18b'];
      const ridge = look.style === 'coastal'
        ? '<path d="m-2.48-2.04 1.39 2.04-1.39 2.04M2.48-2.04 1.09 0l1.39 2.04M-1.09 0h2.18" fill="none"/>'
        : `<path d="${look.style === 'timber' ? 'M-2.48-1.5h4.96m-4.96.6h4.96m-4.96.6h4.96m-4.96.6h4.96m-4.96.6h4.96m-4.96.6h4.96' : 'M-1.65-2.03v4.06m.83-4.06v4.06M.82-2.03v4.06m.83-4.06v4.06'}" fill="none" opacity=".48"/>
           <path d="M0-2.08v4.16" stroke="${tint ?? roof[2]}" stroke-width=".14"/>`;
      return `<g stroke="#855845" stroke-width=".045" stroke-linejoin="round">
        <rect x="${COTTAGE_STEP.x - 0.84}" y="${COTTAGE_STEP.z - 0.23}" width="1.68" height=".46" rx=".06" fill="#ddd0ae"/>
        <rect x="${COTTAGE_STEP.x - 0.725}" y="1.64" width="1.45" height=".7" rx=".06" fill="#c8b499"/>
        <rect x="-2.48" y="-2.04" width="4.96" height="4.08" rx=".08" fill="${tint ?? roof[0]}"/>
        ${look.style === 'coastal' ? '' : `<path d="M0-2.04H2.43Q2.48-2.04 2.48-1.99v3.98q0 .05-.05.05H0Z" fill="${tint ? '#44382f' : roof[1]}" opacity="${tint ? '.14' : '1'}"/>`}
        ${ridge}
        <rect x=".975" y="-1.01" width=".71" height=".74" rx=".05" fill="#ead4ad"/>
        <rect x="1.12" y="-.855" width=".42" height=".43" rx=".03" fill="#8a6b5a"/>
      </g>`;
    }
    case 'orchardTree':
    case 'tree':
      return '<g stroke="#517e52" stroke-width=".05"><path d="M-.88-1.13c.15-.73 1.26-.78 1.65-.21.8-.06 1.21.58 1 1.18.54.71-.06 1.51-.73 1.51-.33.69-1.41.74-1.99.27-.91.01-1.5-.89-1.14-1.58-.33-.49.2-1.24 1.21-1.17Z" fill="#8bac76"/><path d="M-1.22.66c.42.34.82.09.92-.11.63.49 1.25.16 1.37-.25.28.13.53.08.7-.06" fill="none"/><circle cx="-.71" cy="-.26" r=".17" fill="#d69261"/><circle cx=".55" cy=".37" r=".17" fill="#d69261"/></g>';
    case 'flowers':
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
    case 'tabby': {
      const options = {
        'june-appearance': ['#9aaab2', '#627a9e', '#687785'],
        'ellis-appearance': ['#e4d7b4', '#b27758', '#ad946c'],
        gardener: ['#d39a6c', '#658e6e', '#a97452'],
      };
      const [fur, apron, stripes] = Object.hasOwn(options, source) ? options[source] : options.gardener;
      return `<g>
        <path d="M.06-.18Q.4-.72.14-.81" fill="none" stroke="${appearanceColor(look.hairColor) ?? stripes}" stroke-width=".12" stroke-linecap="round"/>
        <ellipse cy="-.07" rx=".41" ry=".33" fill="${appearanceColor(look.topColor) ?? apron}"/>
        <path d="M-.42-.1l-.06-.38.31.17q.17-.05.34 0l.31-.17-.06.38a.43.39 0 1 1-.84 0Z" fill="${appearanceColor(look.bodyColor) ?? fur}" stroke="#80583c" stroke-width=".045"/>
        <path d="M-.17.21q.17-.1.34 0-.05.17-.17.18-.12-.01-.17-.18" fill="#f8e2bc"/>
        <circle cx="-.18" cy=".12" r=".045" fill="#4b4640"/><circle cx=".18" cy=".12" r=".045" fill="#4b4640"/>
        <circle cy=".27" r=".047" fill="#80583c"/>
        ${hatStamp(look)}
      </g>`;
    }
    case 'villager':
      return `<g>
        <ellipse cy="-.07" rx=".39" ry=".29" fill="${appearanceColor(look.topColor) ?? '#667e89'}"/>
        <ellipse cy=".08" rx=".31" ry=".28" fill="${appearanceColor(look.bodyColor) ?? '#dfae88'}"/>
        <circle cy=".35" r=".045" fill="#ba856a"/>
        ${look.headwear === 'none' ? `<ellipse cy="-.07" rx=".31" ry=".22" fill="${appearanceColor(look.hairColor) ?? '#845b44'}"/>` : hatStamp(look)}
      </g>`;
    default:
      return '<rect x="-.4" y="-.4" width=".8" height=".8" rx=".1" fill="#b8ac88"/>';
  }
}
