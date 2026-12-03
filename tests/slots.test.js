import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, readFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { slotStore } from '../content/slots.js';

test('slot isolation, cold reads, competing writers and damaged neighbours', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'crossing-slots-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const open = () =>
    slotStore(dir, (_, s) => {
      if (!Number.isFinite(s?.clock?.minutes)) throw Error('Invalid clock');
    });
  const seed = {
    template: { id: 'alder-bay', mapId: 'alder-bay', name: 'Alder Bay' },
    templateRevision: 'r1',
    project: { tree: 'apple' },
    snapshot: { clock: { minutes: 720 }, wet: false },
  };
  const first = await open().create(seed);
  const second = await open().create(seed);
  seed.template.name = 'New town';
  seed.templateRevision = 'r2';
  const third = await open().create(seed);
  assert.equal((await open().load(first.id)).game.template.name, 'Alder Bay');
  assert.equal((await open().load(third.id)).game.templateRevision, 'r2');
  const end = { clock: { minutes: 800 }, wet: true };
  const results = await Promise.allSettled([1, 2].map(() => open().save(first.id, first.revision, end)));
  assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
  const recovered = await open().load(first.id);
  assert.deepEqual(recovered.game.snapshot, end);
  assert.equal((await open().load(second.id)).game.snapshot.wet, false);
  await assert.rejects(open().save(first.id, recovered.revision, {}), { status: 422 });
  await mkdir(join(dir, first.id + '.json.lock'));
  await assert.rejects(open().save(first.id, recovered.revision, seed.snapshot), { status: 409 });
  assert.deepEqual(await open().load(first.id), recovered);
  const path = join(dir, second.id + '.json');
  const file = JSON.parse(await readFile(path, 'utf8'));
  file.game.snapshot.wet = true;
  await writeFile(path, JSON.stringify(file));
  await assert.rejects(open().load(second.id), /Damaged/);
  await writeFile(path, '{"version":8}');
  assert.match((await open().list()).find((s) => s.id === second.id).error, /Unsupported/);
  assert.equal((await open().list()).filter((s) => !s.error).length, 2);
  await assert.rejects(open().load('../project'), { status: 404 });
});
