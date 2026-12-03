import { siteNames, townKits, townSites } from '../content/town-kit.js';

export function townKitInspector(map) {
  const sites = Object.entries(townSites(map));
  if (!sites.length) return '<p>This map has no town sites.</p>';
  const rows = sites
    .map(
      ([id, point]) =>
        '<fieldset><legend>' +
        siteNames[id] +
        '</legend>' +
        ['x', 'z']
          .map(
            (axis) =>
              '<label>' +
              axis.toUpperCase() +
              ' <input type="number" step="0.1" data-site="' +
              id +
              '" data-coordinate="' +
              axis +
              '" value="' +
              Number(point[axis]) +
              '"></label>',
          )
          .join('') +
        '</fieldset>',
    )
    .join('');
  return (
    '<h3>Town sites</h3><p>Position the crossing in a north–south river and the ladder trail on the south edge of a terrace.</p>' +
    rows +
    '<h3>Town kits</h3><dl>' +
    townKits
      .map(([name, assets, actions]) => '<dt>' + name + '</dt><dd>' + assets + '. ' + actions + '.</dd>')
      .join('') +
    '</dl>'
  );
}
