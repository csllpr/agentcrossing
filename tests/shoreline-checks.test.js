import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { shorelineChecks } from '../content/shoreline-checks.js';
import { surfaceAt } from '../content/terrain.js';

const island = (...features) => ({
  width: 32, depth: 24, terrain: { baseHeight: 1.2, seaLevel: 0, features },
});
const shelf = { id: 'shelf', kind: 'height', x: 0, z: 11, width: 10, depth: 2, rise: -1.6 };
const river = { id: 'inlet', kind: 'river', x: -4, z: 11, width: 2, depth: 2 };

test('a channel covering a wading shelf and its exposed end at the map edge have distinct locations', () => {
  const map = island(shelf, river);
  const issues = shorelineChecks(map);
  assert.equal(issues.length, 2);
  const cut = issues.find(({ kind }) => kind === 'channel-over-shallows');
  assert.equal(cut.featureId, shelf.id);
  assert.equal(cut.riverId, river.id);
  assert.equal(surfaceAt(map, cut.x, cut.z).kind, 'river');
  const rim = issues.find(({ kind }) => kind === 'shallows-at-map-edge');
  assert.equal(rim.side, 'south');
  assert.equal(rim.z, 12);
  assert.equal(surfaceAt(map, rim.x, rim.z).kind, 'shallows');
  assert.equal(surfaceAt(map, rim.x, rim.z + 0.01).kind, 'ocean');
});

test('checks respect bridges and higher relief that already remove the shallows', () => {
  const deck = { ...river, id: 'deck', kind: 'bridge' };
  const terrace = { ...river, id: 'bank', kind: 'height', rise: 0.2 };
  for (const cover of [deck, terrace]) {
    const issues = shorelineChecks(island(shelf, river, cover));
    assert.equal(issues.length, 1);
    assert.equal(issues[0].kind, 'shallows-at-map-edge');
  }
});

test('a channel meeting a beach in deep water, dry cliffs and enclosed shallows pass', () => {
  const slope = { ...shelf, id: 'beach', kind: 'slope', uphill: 'north', z: 8, depth: 8, rise: -2.4 };
  const channel = { ...river, x: 0, z: 11.5, width: 10, depth: 1 };
  const pond = { ...shelf, id: 'pond', x: -6, z: 0 };
  const cliff = { ...shelf, id: 'cliff', x: 11, rise: 3 };
  assert.deepEqual(shorelineChecks(island(slope, channel, pond, cliff)), []);
  assert.deepEqual(shorelineChecks({ width: 32, depth: 24 }), []);
});

test('a narrow wading strip at the side of a slope is measured between the waterline and deep water', () => {
  const map = island({ ...shelf, kind: 'slope', x: 11, z: 0, depth: 0.1, uphill: 'south', rise: -2 });
  const issues = shorelineChecks(map);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].side, 'east');
  const { x, z } = issues[0];
  assert.equal(surfaceAt(map, x, z).kind, 'shallows');
  assert.deepEqual(shorelineChecks(island({ ...shelf, z: 0 }, { ...river, x: -6, z: 0 })), []);
});

test('authored town shorelines have no stranded wading ground', async () => {
  const project = JSON.parse(await readFile(new URL('../content/data/project.json', import.meta.url), 'utf8'));
  for (const map of project.maps) assert.deepEqual(shorelineChecks(map), [], map.name);
});
