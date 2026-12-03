import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, rename, rm } from 'node:fs/promises';

export const revisionOf = (text) => createHash('sha256').update(text).digest('hex');
export const failure = (status, message, diagnostics) =>
  Object.assign(new Error(message), { status, diagnostics });

// A null expected revision creates a document exclusively. All readers see
// either the old complete file or the replacement after its data is flushed.
export async function replaceDocument(file, revision, encode) {
  const lockPath = file + '.lock';
  const lock = await open(lockPath, 'wx').catch((error) => {
    if (error.code === 'EEXIST') throw failure(409, 'Another save is in progress. Try again.');
    throw error;
  });
  const staged = file + '.' + randomUUID() + '.tmp';
  try {
    let previous = null;
    try {
      previous = await readFile(file, 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if ((previous === null ? null : revisionOf(previous)) !== revision)
      throw failure(409, 'The saved revision changed. Reload before saving.');
    const text = await encode(previous);
    const handle = await open(staged, 'wx');
    try {
      await handle.writeFile(text);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(staged, file);
    return revisionOf(text);
  } finally {
    try {
      await rm(staged, { force: true });
    } finally {
      await lock.close();
      await rm(lockPath);
    }
  }
}
