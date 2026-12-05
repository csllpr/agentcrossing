import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectStore } from '../content/store.js';
import { usages, validateProject } from '../content/index.js';
import { appearanceColor, appearanceModel, resolveAppearance } from '../content/appearance.js';

const root = fileURLToPath(new URL('../', import.meta.url));
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'agent-crossing-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'project.json');
  await copyFile(join(root, 'content/data/project.json'), file);
  return { file, store: projectStore(file, root) };
}
test('a freshly opened store recovers map and character edits with stable links', async (t) => {
  const { file, store } = await fixture(t);
  const { project, revision, diagnostics } = await store.load();
  assert.deepEqual(diagnostics, []);
  const map = project.maps[0],
    spawn = map.spawns[0];
  project.characters[0].name = 'Kit';
  map.placements.find((p) => p.id === spawn.targetId).x = 3.9;
  spawn.z = 2.2;
  const originalTrees = usages(project, 'tree')
    .filter((ref) => ref.mapId === map.id)
    .map((ref) => ref.placementId);
  map.placements.push({ id: 'tree-02', assetId: 'tree', x: -8, z: 5, rotation: 45 });
  await store.save(project, revision);
  const reloaded = (await projectStore(file, root).load()).project;
  assert.deepEqual(reloaded, project);
  assert.equal(reloaded.characters.find((c) => c.id === spawn.characterId).name, 'Kit');
  assert.deepEqual(
    usages(reloaded, 'tree')
      .filter((r) => r.mapId === map.id)
      .map((r) => r.placementId),
    [...originalTrees, 'tree-02'],
  );
  assert.equal(usages(reloaded, 'robin')[0].placementId, spawn.id);
  // A placement ID is allowed to match an independent catalog ID.
  const reloadedMap = reloaded.maps[0];
  reloadedMap.spawns[0].targetId = 'tree';
  reloadedMap.placements.find((p) => p.id === 'bed-01').id = 'tree';
  assert.equal(usages(reloaded, 'tree').filter((r) => r.mapId === map.id).length, originalTrees.length + 1);
  assert.equal(usages(reloaded, 'tree', reloadedMap.id)[0].placementId, spawn.id);
});

test('broken IDs, deleted targets and missing resource files identify their owner', async (t) => {
  const { file, store } = await fixture(t);
  const { project, revision } = await store.load();
  const original = await readFile(file, 'utf8');
  project.assets.find((a) => a.id === 'tree').source = 'content/models/missing-tree.json';
  project.maps[0].placements[0].assetId = 'absent';
  project.maps[0].placements = project.maps[0].placements.filter((p) => p.id !== 'bed-01');
  await assert.rejects(
    store.save(project, revision),
    (e) =>
      e.status === 422 &&
      ['house-01', 'robin-spawn', 'tree'].every((id) => e.diagnostics.some((d) => d.owner === id)),
  );
  assert.equal(await readFile(file, 'utf8'), original);
  await writeFile(file, JSON.stringify(project));
  const damaged = await store.load();
  assert.equal(damaged.project.characters[0].name, 'Robin');
  assert.ok(damaged.diagnostics.some((d) => d.owner === 'tree'));
});
test('overlapping and obsolete saves preserve the last valid revision', async (t) => {
  const { store } = await fixture(t);
  const { project, revision } = await store.load();
  const second = structuredClone(project);
  project.characters[0].name = 'First edit';
  second.characters[0].name = 'Another name';
  const results = await Promise.allSettled([store.save(project, revision), store.save(second, revision)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const saved = await store.load();
  await assert.rejects(store.save(second, revision), (e) => e.status === 409);
  assert.deepEqual(await store.load(), saved);
});
test('a failed filesystem operation leaves the prior document intact', async (t) => {
  const { file, store } = await fixture(t);
  const before = await store.load();
  await mkdir(file + '.lock');
  await assert.rejects(store.save(before.project, before.revision));
  assert.deepEqual(await store.load(), before);
});
test('malformed record fields produce diagnostics', () => {
  const issues = validateProject({ version: 0, maps: [null], characters: {}, assets: [{ id: '?' }] });
  assert.ok(issues.length >= 4);
});

test('appearance choices inherit per field and survive a project save without changing sibling instances', async (t) => {
  const { store } = await fixture(t);
  const { project, revision } = await store.load();
  const map = project.maps.find((m) => m.id === 'alder-bay');
  const asset = project.assets.find((a) => a.id === 'park-bench');
  delete asset.appearanceModel; // Project created before modular assets.
  assert.equal(appearanceModel(asset), 'parkBench');
  asset.appearance = { dyeColor: 'sage' };
  const bench = map.placements.find((p) => p.id === 'square-bench');
  bench.appearance = { dyeColor: 'coral' };
  const sibling = map.placements.find((p) => p.assetId === asset.id && p.id !== bench.id);
  assert.equal(resolveAppearance(appearanceModel(asset), asset.appearance, sibling.appearance).dyeColor, 'sage');
  map.player.appearance = { topStyle: 'cardigan' };
  const defaults = resolveAppearance('villager', map.player.appearance);
  assert.equal(defaults.hairStyle, 'crop');
  assert.equal(defaults.topStyle, 'cardigan');
  assert.equal(defaults.hatColor, 'original');
  assert.match(appearanceColor('coral'), /^#[0-9a-f]{6}$/);
  assert.equal(appearanceColor('original'), undefined);
  await store.save(project, revision);
  assert.deepEqual((await store.load()).project, project);
});

test('appearance validation identifies bad slots, selections and recipe family declarations', async (t) => {
  const { store } = await fixture(t);
  const { project, revision } = await store.load();
  const map = project.maps[0], actor = project.characters[0];
  map.player.appearance = { topStyle: 'unlisted' };
  actor.appearance = { wallColor: 'rose' };
  map.spawns[0].appearance = { headwear: 'unlisted' };
  map.placements[0].appearance = null;
  const bench = project.assets.find((a) => a.id === 'park-bench');
  bench.appearanceModel = 'cottage';
  bench.recipe = { model: 'parkBench' };
  const invalid = validateProject(project);
  for (const owner of [map.id + '/player', actor.id, map.id + '/' + map.spawns[0].id, map.id + '/' + map.placements[0].id, bench.id])
    assert.ok(invalid.some((e) => e.owner === owner), owner);
  delete bench.recipe;
  await assert.rejects(store.save(project, revision), (e) => e.status === 422 &&
    e.diagnostics.some((d) => d.owner === bench.id && /recipe must use cottage/.test(d.message)));
});

test('template revisions can author distinct arrival kits on the same map', async (t) => {
  const { store } = await fixture(t);
  const { project, revision } = await store.load();
  const base = {
    name: 'Field school',
    description: 'Arrive with a rod.',
    mapId: 'garden-plaza',
    preview: 'garden-plaza',
  };
  project.templates = [
    { ...base, id: 'field-school', starterKit: ['rod', 'bait'] },
    { ...base, id: 'empty-handed', starterKit: [] },
  ];
  await store.save(project, revision);
  assert.deepEqual((await store.load()).project.templates, project.templates);
  project.templates[0].starterKit = ['missing-tool'];
  project.templates[1].startId = 'missing-district';
  const issues = validateProject(project);
  assert.ok(issues.some((i) => i.owner === 'field-school/player'));
  assert.ok(issues.some((i) => i.owner === 'empty-handed'));
});
