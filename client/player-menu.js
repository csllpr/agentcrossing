import { bearing, renderActivities, renderPlaces, playerText } from './player-activities.js';
import { renderJournal, renderPockets } from './player-pocketbook.js';
import { mountCustomizer } from './player-customizer.js';
import { itemIcon } from './item-icons.js';

const icons = {
  Interact:
    '<path d="M4 5.5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2Z"/><path d="M18 9h1a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2v2l-4-2h-4"/>',
  Pockets:
    '<path d="M5 8h14l1 10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2L5 8Z"/><path d="M8 8V6a4 4 0 1 1 8 0v2M8 12h8v2a3 3 0 0 1-3 3h-2a3 3 0 0 1-3-3v-2Z"/>',
  Places: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  Journal:
    '<path d="M12 6C8 3 5 4 2.5 4.5v14c3-.7 6-.8 9.5 1.5 3.5-2.3 6.5-2.2 9.5-1.5v-14C19 4 16 3 12 6Zm0 0v14"/>',
  wardrobe: '<path d="M9 6a3 3 0 1 1 5 2.2c-1 .8-2 1.1-2 2.8l8 5a1.6 1.6 0 0 1-.9 3H4.9a1.6 1.6 0 0 1-.9-3l8-5"/>',
  cottage: '<path d="m2 11 10-8 10 8M5 9v12h14V9M10 21v-7h4v7"/>',
  dye: '<path d="M12 3c-1.8 3.6-7 8.3-7 12a7 7 0 0 0 14 0c0-3.7-5.2-8.4-7-12Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  coin: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/><path d="m12 9 2 3-2 3-2-3 2-3Z"/>',
  leaf: '<path d="M4 18C3 9 10 5 20 4c0 10-6 17-15 15m-2 2 12-12"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  moon: '<path d="M19.8 14.8A8.6 8.6 0 0 1 9.2 4.2 8.5 8.5 0 1 0 19.8 14.8Z"/>',
  save: '<path d="M4 3h13l4 4v14H3V3h1ZM7 3v6h9V3M7 21v-7h10v7"/>',
};
function icon(name) {
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icons[name] +
    '</svg>'
  );
}

const pages = { Interact: 'F', Pockets: 'I', Places: 'G', Journal: 'J' };
const pageButton = (page, show, dock) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', page);
  button.innerHTML =
    '<span class="dock-icon">' + icon(page) + '</span><span class="dock-label">' + page + '</span>';
  if (dock) {
    button.setAttribute('aria-haspopup', 'dialog');
    button.title = page + ' (' + pages[page] + ')';
    button.innerHTML += '<kbd aria-hidden="true">' + pages[page] + '</kbd>';
  }
  button.onclick = () => show(page);
  return button;
};

export function createPlayHud(root, map) {
  const ui = document.createElement('div');
  ui.className = 'play-hud';
  ui.innerHTML = `
    <div class="plaza-sign"><span class="sun">${icon('sun')}</span><div><h1></h1>
      <div class="plaza-meta"><span class="hud-day"></span><time title="Town time"></time><small></small></div></div></div>
    <div class="hud-actions"></div>
    <div class="player-wallet"><span class="wallet-balance">${icon('coin')}<span></span></span><span class="held-tool" hidden></span></div>
    <div class="activity-card" hidden><span class="resident-icon">${icon('leaf')}</span><div><strong></strong><div class="activity-value"></div></div></div>
    <div class="world-help"><span><kbd>W A S D</kbd> Move</span><span><kbd>E</kbd> Talk</span></div>
    <nav class="play-dock" aria-label="Player controls"></nav>
    <div class="play-context"><span class="destination-pin" hidden></span><button class="nearby-action" hidden><kbd>X</kbd> <span></span></button></div>
    <output class="action-result" hidden></output>
    <button class="speak-prompt" hidden><kbd>E</kbd> Talk</button>
    <section class="conversation" aria-label="Conversation" hidden><strong></strong><p></p>
      <div class="conversation-actions"><button class="chat-actions">More actions</button><button class="chat-continue">Continue <kbd>E</kbd></button></div>
    </section>`;
  ui.querySelector('h1').textContent = map.name;
  root.append(ui);
  return ui;
}

export function setSkyIcon(element, isNight) {
  if (isNight !== element.classList.contains('moon')) {
    element.classList.toggle('moon', isNight);
    element.innerHTML = icon(isNight ? 'moon' : 'sun');
  }
}

// The field prompts favour actions with a short input window over ordinary interactions.
const quickVerbs = [
  'reel',
  'hook',
  'catch',
  'surface',
  'pickup',
  'water',
  'enter',
  'exit',
  'sit',
  'stand',
  'get-up',
  'harvest',
  'pick',
  'shake',
  'read',
  'browse',
  'display',
  'notice',
  'cast',
  'swing',
  'beachcomb',
];

export function mountPlayerMenu(root, ui, world, project, { clearInput, onSaveQuit, arrived }) {
  const get = (selector) => ui.querySelector(selector);
  const dock = get('.play-dock');
  const toast = get('.action-result');
  const pin = get('.destination-pin');
  const quick = get('.nearby-action');
  const balance = get('.wallet-balance span');
  const held = get('.held-tool');
  const interact = pageButton('Interact', show, true);
  dock.append(
    interact,
    ...Object.keys(pages)
      .slice(1)
      .map((page) => pageButton(page, show, true)),
  );

  const dialog = document.createElement('dialog');
  dialog.className = 'player-menu';
  dialog.setAttribute('aria-labelledby', 'player-menu-title');
  dialog.innerHTML = `<header class="player-menu-head"><div class="player-menu-heading"><span class="menu-emblem"></span><h2 id="player-menu-title"></h2></div>
    <button type="button" class="menu-close" aria-label="Close" autofocus>×</button></header>
    <nav class="player-menu-pages" aria-label="Player menu"></nav><div class="player-menu-body"></div>
    <output class="player-feedback" role="status" hidden></output>`;
  root.append(dialog);
  const title = dialog.querySelector('h2');
  title.tabIndex = -1;
  const emblem = dialog.querySelector('.menu-emblem');
  const nav = dialog.querySelector('nav');
  const body = dialog.querySelector('.player-menu-body');
  const feedback = dialog.querySelector('.player-feedback');
  for (const page of Object.keys(pages)) nav.append(pageButton(page, show, false));
  dialog.querySelector('.menu-close').onclick = () => dialog.close();
  get('.chat-actions').onclick = () => show('Interact');
  quick.onclick = useNearby;

  let activePage,
    disposeCustomizer,
    tracking,
    toastTimer,
    currentTool,
    nearby,
    nextScan = 0,
    saving = false;
  function closeCustomizer() {
    disposeCustomizer?.();
    disposeCustomizer = null;
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) closeCustomizer();
  });
  function notify(message) {
    clearTimeout(toastTimer);
    toast.textContent = message;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 4500);
  }
  function track(target, traveller) {
    tracking = { target, traveller };
    updateRoute();
  }
  function updateRoute() {
    if (!tracking) return;
    const { target, traveller } = tracking;
    if (traveller.mode !== 'walking' || traveller.actionTarget !== target.id) {
      tracking = null;
      pin.hidden = true;
      if (
        traveller === world.player &&
        traveller.lastOutcome?.action === 'walk' &&
        traveller.lastOutcome.status === 'completed'
      ) {
        notify('Arrived at ' + target.name);
        arrived?.(target);
      }
      return;
    }
    const name =
      traveller === world.player
        ? ''
        : (traveller.name ||
            project.characters.find((c) => c.id === traveller.characterId)?.name ||
            'Neighbour') + ' · ';
    const text = name + target.name + ' · ' + bearing(traveller, target);
    if (pin.textContent !== text) pin.textContent = text;
    pin.hidden = false;
  }
  function walkTo(target) {
    const result = world.request(world.player.id, { type: 'walk', targetId: target.id });
    if (!result.ok) return report(result.reason);
    dialog.close();
    track(target, world.player);
    nextScan = 0;
  }
  function report(message) {
    feedback.textContent = playerText(world, project, message);
    feedback.hidden = false;
  }
  function run(action, residentId) {
    if (action.type === 'set-appearance') {
      openCustomizer(action, residentId);
      return;
    }
    const result = residentId
      ? world.inviteAction(residentId, action)
      : world.request(world.player.id, action);
    nextScan = 0;
    // A refused action can still use up a timed opportunity (such as a missed bite).
    if (!result.ok || activePage === 'Pockets') {
      const previous = document.activeElement;
      const label = previous?.getAttribute('aria-label') || previous?.textContent;
      render();
      const nextFocus =
        [...body.querySelectorAll('[data-verb]')].find(
          (b) =>
            b.dataset.verb === action.type &&
            !b.disabled &&
            (b.getAttribute('aria-label') || b.textContent) === label,
        ) ||
        body.querySelector('[data-pocket-instance][aria-pressed="true"]') ||
        dialog.querySelector('.menu-close');
      nextFocus.focus({ preventScroll: true });
      report(result.reason);
      return;
    }
    dialog.close();
    notify(playerText(world, project, result.reason));
  }
  function openCustomizer(action, residentId) {
    const actor = residentId ? world.actor(residentId) : world.player;
    const subject = world.customization.subjects(actor).find((s) => s.targetId === action.targetId);
    if (!subject) return report('Move closer to customize this item.');
    closeCustomizer();
    const wardrobe = action.targetId === 'town/self/' + actor.id;
    const cottage = subject.model === 'cottage';
    const subjectTitle = !residentId && wardrobe ? 'Wardrobe' : subject.name;
    title.textContent = wardrobe || cottage ? subjectTitle : 'Dye ' + subject.name;
    emblem.innerHTML = icon(wardrobe ? 'wardrobe' : cottage ? 'cottage' : 'dye');
    feedback.hidden = true;
    const invitation = () => [...body.querySelectorAll('[data-invitation-for]')].find(
      (d) => d.dataset.invitationFor === residentId,
    );
    const inviteValue = residentId && invitation()?.querySelector('select').value;
    disposeCustomizer = mountCustomizer(body, subject, {
      apply(appearance) {
        const request = { ...action, appearance };
        const result = residentId ? world.inviteAction(residentId, request) : world.request(actor.id, request);
        if (!result.ok) return report(result.reason);
        nextScan = 0;
        dialog.close();
        notify(playerText(world, project, result.reason));
      },
      back() {
        show(activePage);
        const details = residentId && invitation();
        if (details) {
          details.open = true;
          details.querySelector('select').value = inviteValue;
          details.querySelector('button').focus({ preventScroll: true });
          return;
        }
        [...body.querySelectorAll('[data-verb]')].find(
          (b) => b.dataset.verb === action.type && b.dataset.target === action.targetId,
        )?.focus({ preventScroll: true });
      },
      report,
    });
    body.scrollTop = 0;
    title.focus({ preventScroll: true });
  }
  function render() {
    closeCustomizer();
    if (activePage === 'Pockets') renderPockets(body, world, (action) => run(action));
    if (activePage === 'Journal') renderJournal(body, world, project);
    if (activePage === 'Places') renderPlaces(body, world, project, walkTo);
    if (activePage === 'Interact')
      renderActivities(
        body,
        world,
        project,
        (action) => run(action),
        (id, action) => run(action, id),
        () => show('Places'),
      );
  }
  function show(page) {
    if (saving || !Object.hasOwn(pages, page)) return;
    clearInput();
    activePage = page;
    dialog.dataset.page = page;
    title.textContent = page;
    emblem.innerHTML = icon(page);
    for (const b of nav.children)
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-label') === page));
    feedback.hidden = true;
    feedback.textContent = '';
    render();
    body.scrollTop = 0;
    if (!dialog.open) dialog.showModal();
  }
  function shortcut(code) {
    const page = Object.keys(pages).find((p) => code === 'Key' + pages[p]);
    if (!page) return false;
    if (dialog.open && activePage === page) dialog.close();
    else show(page);
    return true;
  }
  function useNearby() {
    if (!nearby || saving || dialog.open || world.conversationResident) return;
    const result = world.request(world.player.id, nearby);
    notify(playerText(world, project, result.reason));
    nextScan = 0;
  }
  let previousOutcome = world.player.lastOutcome;
  function update() {
    const outcome = world.player.lastOutcome;
    if (outcome !== previousOutcome) {
      previousOutcome = outcome;
      if (outcome?.action === 'water' && outcome.status === 'completed') notify(outcome.reason);
    }
    const account = world.living.account(world.player);
    const coins = String(account.balance);
    if (balance.textContent !== coins) {
      balance.textContent = coins;
      balance.parentElement.setAttribute('aria-label', coins + ' coins');
      balance.parentElement.title = coins + ' coins';
    }
    if (currentTool !== account.held) {
      currentTool = account.held;
      const tool = world.living.equipped(world.player);
      held.hidden = !tool;
      held.replaceChildren();
      if (tool) {
        const def = world.living.state.items[tool.definitionId];
        const name = document.createElement('span');
        name.textContent = def.name;
        held.append(itemIcon(def), name);
        held.title = 'Equipped · ' + def.name;
      }
    }
    updateRoute();
    if (world.time < nextScan) return;
    nextScan = world.time + 0.25;
    const actions = world.actions(world.player.id);
    nearby = quickVerbs
      .map((type) => actions.find((a) => a.type === type && a.available !== false))
      .find(Boolean);
    quick.hidden = !nearby || Boolean(world.conversationResident);
    if (nearby && quick.lastElementChild.textContent !== nearby.label)
      quick.lastElementChild.textContent = nearby.label;
    const favour = world.living.state.favours.find(
      (f) => f.courier === world.player.id && f.status === 'offered',
    );
    if (favour && interact.dataset.favour !== favour.id) {
      interact.dataset.favour = favour.id;
      const neighbour = world.actor(favour.requester);
      const who =
        neighbour?.name ||
        project.characters.find((c) => c.id === neighbour?.characterId)?.name ||
        'A neighbour';
      notify(
        who +
          ' asked for ' +
          (world.living.state.items[favour.item]?.name || 'an apple') +
          '. Open Interact nearby to answer.',
      );
    }
  }

  if (world.player.mode === 'walking') {
    const target = world.targets(world.player).find((t) => t.id === world.player.actionTarget);
    if (target)
      track(
        {
          ...target,
          name: target.name || project.assets.find((a) => a.id === target.assetId)?.name || 'Destination',
        },
        world.player,
      );
  }
  if (onSaveQuit) {
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'save-quit';
    save.setAttribute('aria-label', 'Save & Quit');
    save.title = 'Save & Quit';
    save.innerHTML = icon('save') + '<span>Save &amp; Quit</span>';
    save.onclick = async () => {
      if (saving) return;
      clearInput();
      saving = true;
      ui.inert = true;
      save.lastElementChild.textContent = 'Saving…';
      try {
        await onSaveQuit();
      } catch (error) {
        notify(error.message);
      } finally {
        saving = false;
        ui.inert = false;
        save.lastElementChild.textContent = 'Save & Quit';
      }
    };
    get('.hud-actions').append(save);
  }
  return {
    dialog,
    show,
    shortcut,
    useNearby,
    notify,
    track,
    update,
    get saving() {
      return saving;
    },
    dispose() {
      clearTimeout(toastTimer);
      closeCustomizer();
      dialog.remove();
    },
  };
}
