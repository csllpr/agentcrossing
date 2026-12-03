import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { failure, replaceDocument, revisionOf } from './atomic-document.js';

const slotId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
function fileName(id) {
  if (!slotId.test(id)) throw failure(404, 'Unknown game slot.');
  return id + '.json';
}
function summary(game, revision) {
  const { id, template, templateRevision, savedAt, snapshot } = game;
  return {
    id,
    name: template.name,
    templateId: template.id,
    templateRevision,
    savedAt,
    revision,
    minutes: snapshot.clock.minutes,
    day: snapshot.day ?? 1,
  };
}

export function slotStore(directory, validateSnapshot) {
  function decode(text, id) {
    try {
      const { version, game, checksum } = JSON.parse(text);
      if (version !== 1) throw Error('Unsupported slot format.');
      if (game.id !== id || revisionOf(JSON.stringify(game)) !== checksum) throw Error('Damaged save data.');
      validateSnapshot(game.project, game.snapshot, game.template.mapId);
      return game;
    } catch (error) {
      throw failure(422, 'Cannot read this game. ' + error.message);
    }
  }
  const encode = (game) => JSON.stringify({ version: 1, game, checksum: revisionOf(JSON.stringify(game)) });
  async function load(id) {
    const text = await readFile(join(directory, fileName(id)), 'utf8');
    return { game: decode(text, id), revision: revisionOf(text) };
  }
  async function list() {
    await mkdir(directory, { recursive: true });
    const entries = await Promise.all(
      (await readdir(directory))
        .filter((name) => name.endsWith('.json') && slotId.test(name.slice(0, -5)))
        .map(async (name) => {
          const id = name.slice(0, -5);
          try {
            const { game, revision } = await load(id);
            return summary(game, revision);
          } catch (error) {
            return { id, error: error.message };
          }
        }),
    );
    return entries.sort(
      (a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? '') || a.id.localeCompare(b.id),
    );
  }
  async function create({ template, templateRevision, project, snapshot }) {
    validateSnapshot(project, snapshot, template.mapId);
    await mkdir(directory, { recursive: true });
    const id = randomUUID();
    const game = { id, template, templateRevision, project, snapshot, savedAt: new Date().toISOString() };
    const revision = await replaceDocument(join(directory, fileName(id)), null, () => encode(game));
    return summary(game, revision);
  }
  async function save(id, revision, snapshot) {
    if (typeof revision !== 'string') throw failure(409, 'Supply the revision of the loaded game.');
    let game;
    const next = await replaceDocument(join(directory, fileName(id)), revision, (previous) => {
      game = decode(previous, id);
      try {
        validateSnapshot(game.project, snapshot, game.template.mapId);
      } catch (error) {
        throw failure(422, error.message);
      }
      game.snapshot = snapshot;
      game.savedAt = new Date().toISOString();
      return encode(game);
    });
    return summary(game, next);
  }
  return { create, list, load, save };
}
