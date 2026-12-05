import { readFile, stat } from 'node:fs/promises';
import { replaceDocument, revisionOf, failure } from './atomic-document.js';
import { resolve } from 'node:path';
import { parseProject, serializeProject, validateProject } from './index.js';
import { validateAppearanceRecipe } from './appearance.js';

export function projectStore(file, root) {
  async function inspect(project) {
    const diagnostics = validateProject(project);
    for (const asset of Array.isArray(project?.assets) ? project.assets : []) {
      if (!asset?.source || !/^content\/models\/[\w.-]+\.json$/.test(asset.source)) continue;
      try {
        const info = await stat(resolve(root, asset.source));
        if (!info.isFile()) throw new Error();
        const recipe = JSON.parse(await readFile(resolve(root, asset.source), 'utf8'));
        const issue = validateAppearanceRecipe(asset, recipe);
        if (issue) diagnostics.push({ owner: asset.id, message: issue });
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
    return { project, revision: revisionOf(text), diagnostics: await inspect(project) };
  }
  async function save(project, revision) {
    const diagnostics = await inspect(project);
    if (diagnostics.length)
      throw failure(422, diagnostics.map((d) => d.owner + ' — ' + d.message).join('\n'), diagnostics);
    const nextRevision = await replaceDocument(file, revision, () => serializeProject(project));
    return { project, revision: nextRevision, diagnostics: [] };
  }
  return { load, save };
}
