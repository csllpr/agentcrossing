import { worldTemplates } from '../content/templates.js';
import { formatTime } from '../sim/day-clock.js';
import { readSettings } from './settings.js';

export async function gameRequest(path, method = 'GET', body) {
  const response = await fetch('/api/slots' + path, {
    method,
    cache: 'no-store',
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.message);
  return result;
}

const node = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
};
const button = (text, click, className) => {
  const el = node('button', text, className);
  el.onclick = click;
  return el;
};

export async function mountLibrary(root, { project, revision, templateError }, go) {
  const slots = await gameRequest('');
  const valid = slots.filter((s) => !s.error);
  const resume = (id) => go('/play?slot=' + encodeURIComponent(id));
  const section = node('section', undefined, 'game-library');
  const heading = node('header');
  const title = node('h1');
  const tabs = node('nav');
  tabs.setAttribute('aria-label', 'Games');
  const cards = node('div', undefined, 'template-grid');
  const notice = node('p', '', 'game-message');
  notice.setAttribute('role', 'status');
  const newest = valid[0];
  if (newest) tabs.append(button('Continue', () => resume(newest.id), 'primary'));
  const newGame = button('New Game', () => show('new'));
  const load = button('Load (' + slots.length + ')', () => show('load'));
  tabs.append(newGame, load);
  load.disabled = !slots.length;
  heading.append(title, tabs);
  section.append(heading, cards, notice);
  root.replaceChildren(section);
  let creating = false;

  function show(view) {
    title.textContent = view === 'load' ? 'Saved towns' : 'Choose your town';
    newGame.setAttribute('aria-pressed', String(view === 'new'));
    load.setAttribute('aria-pressed', String(view === 'load'));
    cards.replaceChildren();
    notice.textContent = templateError ? 'Unable to read starting templates. ' + templateError : '';
    if (view === 'load') {
      for (const slot of slots) {
        const card = node('article', undefined, 'slot-card');
        card.append(
          node('h2', slot.name || 'Unavailable town'),
          node(
            'p',
            slot.error ||
              'Day ' +
                slot.day +
                ' · ' +
                formatTime(slot.minutes) +
                ' · Saved ' +
                new Date(slot.savedAt).toLocaleString(),
          ),
        );
        if (!slot.error) card.append(button('Load ' + slot.name, () => resume(slot.id)));
        cards.append(card);
      }
      return;
    }
    for (const template of worldTemplates(project)) {
      const map = project.maps.find((m) => m.id === template.mapId);
      if (!map) continue;
      const card = node('article', undefined, 'template-card');
      const picture = template.preview ?? map.id;
      if (['alder-bay', 'garden-plaza'].includes(picture)) {
        const preview = node('img');
        preview.src = '/app/previews/' + picture + '.jpg';
        preview.alt = map.name + ' from the arrival road';
        card.append(preview);
      }
      const details = node('div');
      const neighbours = map.spawns
        .map((s) => project.characters.find((c) => c.id === s.characterId)?.name)
        .filter(Boolean);
      const launch = button(
        'Start in ' + template.name,
        async () => {
          if (creating) return;
          creating = true;
          for (const el of section.querySelectorAll('button')) el.disabled = true;
          try {
            const settings = readSettings();
            const slot = await gameRequest('', 'POST', {
              templateId: template.id,
              revision,
              minutes: settings.timeOfDay,
              scale: settings.timeScale,
            });
            if (section.isConnected) resume(slot.id);
          } catch (error) {
            notice.textContent = error.message;
            for (const el of section.querySelectorAll('button')) el.disabled = false;
            load.disabled = !slots.length;
          } finally {
            creating = false;
          }
        },
        'primary',
      );
      details.append(
        node('small', neighbours.join(' · ') || 'Uninhabited'),
        node('h2', template.name),
        node('p', template.description),
        launch,
      );
      card.append(details);
      cards.append(card);
    }
  }
  show(newest ? 'load' : 'new');
}
