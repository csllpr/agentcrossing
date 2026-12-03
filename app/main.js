import { createWorld } from '../sim/world.js';
import { attachResidents, controllerFor } from '../residents/index.js';

const root = document.querySelector('#workspace');
const state = {};
let current,
  dispose,
  generation = 0,
  mode;
async function readSaved() {
  const response = await fetch('/api/project', { cache: 'no-store' });
  if (!response.ok) throw Error((await response.json()).message);
  return response.json();
}
async function save(draft, revision = current.revision) {
  const response = await fetch('/api/project', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revision, project: draft }),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(Error(result.message), { diagnostics: result.diagnostics });
  current = result;
  return result;
}
async function route() {
  const token = ++generation;
  dispose?.();
  dispose = null;
  const pane = document.createElement('div');
  root.replaceChildren(pane);
  mode = location.pathname === '/backstage' ? 'backstage' : 'play';
  pane.className = mode + '-pane';
  for (const link of document.querySelectorAll('[data-mode]')) {
    if (link.dataset.mode === mode) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = (mode === 'play' ? 'Play' : 'Backstage') + ' · Agent Crossing';
  try {
    const saved = await readSaved();
    if (token !== generation) return;
    current = saved;
    const { project, diagnostics } = saved;
    let destroy;
    if (mode === 'backstage') {
      const { mountBackstage } = await import('../backstage/index.js');
      if (token !== generation) return;
      destroy = await mountBackstage(pane, {
        project,
        diagnostics,
        revision: saved.revision,
        save,
        onPlay: launch,
        state,
      });
    } else {
      const { mountPlay } = await import('../client/play.js');
      if (token !== generation) return;
      const query = new URLSearchParams(location.search);
      const map = query.has('map') ? project.maps.find((m) => m.id === query.get('map')) : project.maps[0];
      if (!map) throw Error('Unknown saved map.');
      const session = createWorld(project, map.id);
      const detach = attachResidents(session, (spawn) =>
        controllerFor(
          query.get('controller') || project.characters.find((c) => c.id === spawn.characterId).controllerId,
        ),
      );
      try {
        const cleanup = await mountPlay(pane, {
          project,
          map,
          session,
          focusId: query.get('focus'),
          onBack: () => go('/backstage'),
          onRestart: route,
        });
        destroy = () => {
          detach();
          cleanup?.();
        };
      } catch (error) {
        detach();
        throw error;
      }
    }
    if (token === generation) dispose = destroy;
    else destroy?.();
  } catch (error) {
    if (token !== generation) return;
    const message = document.createElement('section');
    message.className = 'shell-error';
    const title = document.createElement('h2');
    title.textContent = 'Unable to open ' + (mode === 'play' ? 'Play' : 'Backstage');
    const detail = document.createElement('p');
    detail.textContent = error.message;
    message.append(title, detail);
    pane.replaceChildren(message);
    console.error(error);
  }
}
function go(url) {
  history.pushState({}, '', url);
  route();
}
function launch(mapId, focusId) {
  const query = new URLSearchParams({ map: mapId });
  if (focusId) query.set('focus', focusId);
  go('/play?' + query);
}
for (const link of document.querySelectorAll('.shell-bar a')) {
  link.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (mode === 'backstage' && link.pathname === '/play' && state.launchSaved) return state.launchSaved();
    if (mode !== link.pathname.slice(1)) go(link.pathname);
  });
}
window.addEventListener('popstate', route);
route();
