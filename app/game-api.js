import { dirname, join, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { worldTemplates } from '../content/templates.js';
import { slotStore } from '../content/slots.js';
import { failure } from '../content/atomic-document.js';
import { validateAppearanceRecipe } from '../content/appearance.js';
import { createWorld, restoreWorld } from '../sim/world.js';

export function gameApi(store, projectFile, root) {
  const slots = slotStore(
    process.env.AGENT_CROSSING_SLOTS || join(dirname(projectFile), '.agent-crossing', 'slots'),
    (project, snapshot, mapId) => {
      if (snapshot?.mapId !== mapId) throw Error('Snapshot belongs to a different town.');
      restoreWorld(project, snapshot);
    },
  );

  async function create(request) {
    const { project, revision, diagnostics } = await store.load();
    if (diagnostics.length)
      throw failure(422, 'Repair the template in Backstage before starting a game.', diagnostics);
    if (request.revision !== revision)
      throw failure(409, 'Templates changed. Reload to see the new arrivals.');
    const template = worldTemplates(project).find((t) => t.id === request.templateId);
    if (!template) throw failure(404, 'Unknown world template.');
    // Keep even the model recipes embedded with their authored asset records.
    await Promise.all(
      project.assets.map(async (a) => {
        a.recipe = JSON.parse(await readFile(resolve(root, a.source), 'utf8'));
        const issue = validateAppearanceRecipe(a, a.recipe);
        if (issue) throw failure(422, a.name + ': ' + issue);
      }),
    );
    if (template.starterKit)
      project.maps.find((m) => m.id === template.mapId).player.starterKit = structuredClone(
        template.starterKit,
      );
    const world = createWorld(project, template.mapId, template.startId);
    if (Number.isFinite(request.minutes)) world.clock.setTime(request.minutes);
    if ([0, 1, 60, 600, 3600].includes(request.scale)) world.clock.setScale(request.scale);
    return slots.create({ template, templateRevision: revision, project, snapshot: world.snapshot() });
  }
  return { ...slots, create };
}
