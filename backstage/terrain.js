import { esc } from './symbols.js';

export const OCEAN = '@ocean';
export const featureNames = {
  height: 'Height',
  slope: 'Slope',
  river: 'River',
  road: 'Road',
  bridge: 'Bridge',
};
const sizes = { height: [5, 3], slope: [2, 3], river: [2, 5], road: [6, 2], bridge: [4, 2] };
export const metres = (value) => (Number.isFinite(value) ? Number(value.toFixed(2)) + ' m' : '—');

export function newFeature(map, id, kind, centre) {
  const [w, d] = sizes[kind];
  const feature = {
    id,
    name: featureNames[kind],
    kind,
    x: centre.cx,
    z: centre.cz,
    width: Math.min(w, map.width),
    depth: Math.min(d, map.depth),
  };
  if (kind === 'height' || kind === 'slope') feature.rise = 1;
  if (kind === 'slope') {
    feature.uphill = 'north';
    const terrace = map.terrain.features.findLast((f) => f.kind === 'height');
    if (terrace) {
      feature.x = terrace.x;
      feature.z = terrace.z + (terrace.depth + feature.depth) / 2;
      feature.rise = terrace.rise;
      if (terrace.rise < 0) feature.uphill = 'south';
    }
  }
  if (kind === 'bridge') {
    const river = map.terrain.features.findLast((f) => f.kind === 'river');
    if (river) {
      feature.x = river.x;
      feature.z = river.z;
      if (river.width <= river.depth) feature.width = Math.min(map.width, river.width + 1);
      else {
        feature.depth = Math.min(map.depth, river.depth + 1);
        feature.width = Math.min(2, map.width);
      }
    }
  }
  const clampCentre = (pos, mapSize, size) =>
    Math.max((size - mapSize) / 2, Math.min((mapSize - size) / 2, pos));
  feature.x = clampCentre(feature.x, map.width, feature.width);
  feature.z = clampCentre(feature.z, map.depth, feature.depth);
  return feature;
}

export function featureMeasure(f, terrain) {
  if (f.kind === 'height') return metres(terrain.baseHeight + f.rise) + ' elevation';
  if (f.kind === 'slope') {
    const run = ['east', 'west'].includes(f.uphill) ? f.width : f.depth;
    return run > 0 ? Math.round((Math.abs(f.rise) / run) * 100) + '% grade · ' + f.uphill : '';
  }
  if (f.kind === 'river') return metres(terrain.seaLevel) + ' water level';
  if (f.kind === 'bridge') return metres(Math.max(f.width, f.depth)) + ' span';
  return metres(Math.min(f.width, f.depth)) + ' wide';
}

export const terrainDefs = `
  <pattern id="bs-waves" width="1.8" height="1.1" patternUnits="userSpaceOnUse">
    <path d="M.2.46q.2.09.42 0m.60.44q.17.07.32 0" fill="none" stroke="#d2e9dc" stroke-width=".045"/>
  </pattern>
  <pattern id="bs-gravel" width=".71" height=".48" patternUnits="userSpaceOnUse">
    <path d="M.1.11h.06m.31.23h.09" fill="none" stroke="#bda270" stroke-width=".045"/>
  </pattern>
  <pattern id="bs-deck" width=".32" height=".32" patternUnits="userSpaceOnUse">
    <path d="M0 0v.32" stroke="#866849" stroke-width=".055"/>
  </pattern>
  <pattern id="bs-deck-ns" width=".32" height=".32" patternUnits="userSpaceOnUse">
    <path d="M0 0h.32" stroke="#866849" stroke-width=".055"/>
  </pattern>`;

export function drawFeature(feature) {
  const { id, name, kind, x, z, width, depth } = feature;
  if (!featureNames[kind] || ![x, z, width, depth].every(Number.isFinite) || width <= 0 || depth <= 0)
    return '';
  const left = -width / 2,
    top = -depth / 2;
  const rect = `x="${left}" y="${top}" width="${width}" height="${depth}"`;
  const shape = (colour, stroke, body = '') =>
    `<rect ${rect} fill="${colour}" stroke="${stroke}" stroke-width=".065"/>${body}`;
  let geometry;
  switch (kind) {
    case 'height': {
      geometry = shape(
        '#9bb780',
        '#698d66',
        `<path d="M${left},${-top - 0.16}h${width}" stroke="#729367" stroke-width=".16"/>`,
      );
      break;
    }
    case 'slope': {
      const angle = { north: 0, east: 90, south: 180, west: 270 }[feature.uphill] || 0;
      const length = angle % 180 === 0 ? depth : width;
      const cross = angle % 180 === 0 ? width : depth;
      // Hachures run across the fall line.
      const ticks = [-0.34, -0.15, 0.06, 0.29]
        .map(
          (k, i) => `<path d="M${-cross * (0.42 - i * 0.045)} ${k * length}h${cross * (0.84 - i * 0.09)}"/>`,
        )
        .join('');
      geometry = shape(
        '#b7cb95',
        '#839d71',
        `<g transform="rotate(${angle})" stroke="#85a076" stroke-width=".055" fill="none">${ticks}</g>`,
      );
      break;
    }
    case 'river':
      geometry = shape('#8ec4c5', '#679da3', `<rect ${rect} fill="url(#bs-waves)"/>`);
      break;
    case 'road':
      geometry = shape(
        feature.surface === 'stone' ? '#cfc6ae' : '#e5cb99',
        '#c9b287',
        `<rect ${rect} fill="url(#bs-gravel)"/>`,
      );
      break;
    case 'bridge': {
      const eastWest = width >= depth;
      const rail = eastWest
        ? `M${left} ${top + 0.1}h${width}m0 ${depth - 0.2}h${-width}`
        : `M${left + 0.1} ${top}v${depth}m${width - 0.2} 0v${-depth}`;
      geometry = shape(
        '#caab80',
        '#735c49',
        `<rect ${rect} fill="url(#bs-deck${eastWest ? '' : '-ns'})"/>
        <path d="${rail}" fill="none" stroke="#806349" stroke-width=".12"/>`,
      );
      break;
    }
  }
  return `<g data-marker="${esc(id)}" aria-label="${esc(name)}" transform="translate(${x} ${z})">
    <title>${esc(name)} · ${featureNames[kind]}</title>${geometry}</g>`;
}

export function surveyMarks(feature, terrain) {
  const { x, z, width, depth, kind } = feature;
  if (![x, z, width, depth].every(Number.isFinite) || width <= 0 || depth <= 0) return '';
  let mark;
  if (kind === 'height') {
    mark = `<text x="${width / 2 - 0.2}" y="${-depth / 2 + 0.54}" text-anchor="end" font-size=".42" fill="#355740" font-weight="700" stroke="#d2e3bd" stroke-width=".08" paint-order="stroke">${metres(terrain.baseHeight + feature.rise)}</text>`;
  } else if (kind === 'slope') {
    const angle = { north: 0, east: 90, south: 180, west: 270 }[feature.uphill] || 0;
    const shaft = Math.min(angle % 180 === 0 ? depth : width, 3) * 0.29;
    const tip = Math.min(shaft * 0.55, (angle % 180 === 0 ? width : depth) * 0.27);
    const arrow = `M0 ${shaft}V${-shaft}m${-tip} ${tip}l${tip} ${-tip} ${tip} ${tip}`;
    mark = `<g transform="rotate(${angle})" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${arrow}" stroke="#f6f4d9" stroke-width=".21"/><path d="${arrow}" stroke="#4d744e" stroke-width=".10"/></g>`;
  } else return '';
  return `<g transform="translate(${x} ${z})" pointer-events="none">${mark}</g>`;
}
