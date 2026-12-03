// Projects made before templates existed inherit one arrival per saved map.
export function worldTemplates(project) {
  return (
    project.templates ??
    [...project.maps]
      .sort((a, b) => Number(b.id === project.defaultMapId) - Number(a.id === project.defaultMapId))
      .map((map) => ({
        id: map.id,
        name: map.name,
        mapId: map.id,
        startId: null,
        preview: map.id === 'alder-bay' || map.id === 'garden-plaza' ? map.id : null,
        description:
          map.id === 'alder-bay'
            ? 'Arrive by the market road. Explore the orchards, river crossings and hilltop neighbourhoods.'
            : 'Start beside the cottage. The flower garden and orchard are a short walk along the plaza road.',
      }))
  );
}

export function validateTemplates(project, report) {
  if (project.templates === undefined) return;
  if (!Array.isArray(project.templates) || !project.templates.length)
    return report('templates', 'Choose at least one world template.');
  const ids = new Set();
  for (const t of project.templates) {
    if (!/^[a-z][a-z0-9-]*$/.test(t?.id ?? '') || ids.has(t.id))
      return report('templates', 'Each template needs a unique stable ID.');
    ids.add(t.id);
    const map = project.maps?.find((m) => m?.id === t.mapId);
    if (!map) report(t.id, 'Unknown starting map.');
    if (t.preview != null && !['alder-bay','garden-plaza'].includes(t.preview)) report(t.id,'Unknown preview picture.');
    if (t.startId && !map?.testStarts?.some((s) => s.id === t.startId))
      report(t.id, 'Unknown arrival point.');
    if (!t.name?.trim?.() || typeof t.description !== 'string')
      report(t.id, 'Supply a template name and description.');
  }
}
