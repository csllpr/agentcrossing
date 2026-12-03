import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, rename, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseProject, serializeProject, validateProject } from './index.js';

const digest = (text) => createHash('sha256').update(text).digest('hex');
function failure(status, message, diagnostics) {
  return Object.assign(new Error(message), { status, diagnostics });
}

export function projectStore(file, root) {
  async function inspect(project) {
    const diagnostics = validateProject(project);
    for (const asset of Array.isArray(project?.assets) ? project.assets : []) {
      if (!asset?.source || !/^content\/models\/[\w.-]+\.json$/.test(asset.source)) continue;
      try {
        const info = await stat(resolve(root, asset.source));
        if (!info.isFile()) throw new Error();
        JSON.parse(await readFile(resolve(root, asset.source), 'utf8'));
      } catch {
        diagnostics.push({
          owner: asset.id,
          message: 'Missing or unreadable model at ' + asset.source + '.',
        });
      }
    }
    return diagnostics;
  }
  async function load() {
    const text = await readFile(file, 'utf8');
    const project = parseProject(text);
    return { project, revision: digest(text), diagnostics: await inspect(project) };
  }
  async function save(project, revision) {
    const diagnostics = await inspect(project);
    if (diagnostics.length)
      throw failure(422, diagnostics.map((d) => d.owner + ' — ' + d.message).join('\n'), diagnostics);
    const lockPath = file + '.lock';
    const lock = await open(lockPath, 'wx').catch((error) => {
      if (error.code === 'EEXIST')
        throw failure(409, 'Another save holds the project lock. Retry after that save finishes.');
      throw error;
    });
    const staged = file + '.' + randomUUID() + '.tmp';
    try {
      const previous = await readFile(file, 'utf8');
      if (digest(previous) !== revision)
        throw failure(409, 'The project changed on disk. Reload before saving.');
      const text = serializeProject(project);
      const handle = await open(staged, 'wx');
      try {
        await handle.writeFile(text);
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(staged, file);
      return { project, revision: digest(text), diagnostics: [] };
    } finally {
      try {
        await rm(staged, { force: true });
      } finally {
        await lock.close();
        await rm(lockPath);
      }
    }
  }
  return { load, save };
}
