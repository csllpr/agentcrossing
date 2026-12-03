import { itemIcon } from './item-icons.js';
import { formatTime } from '../sim/day-clock.js';

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const button = (text, click) => {
  const b = el('button', text);
  b.type = 'button';
  b.onclick = click;
  return b;
};
const words = (id) => String(id || '').replaceAll('-', ' ');
function bearing(from, to) {
  const dx = to.x - from.x,
    dz = to.z - from.z;
  const direction = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
    (Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8
  ];
  return Math.round(Math.hypot(dx, dz)) + ' m ' + direction;
}
export function mountFieldGuide(root, ui, world, project, clearInput, saveQuit, arrived) {
  const dialog = el('dialog', undefined, 'field-guide');
  dialog.setAttribute('aria-label', 'Town notebook');
  const head = el('header');
  const heading = el('h2', 'Town notebook');
  const close = button('Close', () => dialog.close());
  head.append(heading, close);
  const nav = el('nav'),
    body = el('section'),
    note = el('p', '', 'guide-feedback');
  note.setAttribute('role', 'status');
  dialog.append(head, nav, body, note);
  const toggle = button('Notebook', () => show());
  toggle.className = 'notebook-button';
  toggle.title = 'Town notebook (F)';
  const toast = el('output', '', 'action-result');
  toast.hidden = true;
  const pin = el('div', '', 'destination-pin');
  pin.hidden = true;
  const quick = button('', () => useNearby());
  quick.className = 'nearby-action';
  quick.hidden = true;
  ui.append(toggle, toast, pin, quick);
  let nearby,
    nextScan = 0;
  let actor = world.player,
    tab = 'Actions',
    tracking,
    timer,
    busy = false;
  const displayName = (a) =>
    a === world.player
      ? 'You'
      : a.name || project.characters.find((c) => c.id === a.characterId)?.name || a.id;
  function notify(text) {
    clearTimeout(timer);
    toast.textContent = text;
    toast.hidden = false;
    timer = setTimeout(() => {
      toast.hidden = true;
    }, 4500);
  }
  const allTargets = () => {
    const fixtures = [...(world.living?.targets(actor) ?? []), ...(world.town?.targets?.(actor) ?? [])];
    const placed =
      actor.location && actor.location !== 'outdoors'
        ? []
        : world.placements.map((p) => ({
            ...p,
            name: project.assets.find((a) => a.id === p.assetId)?.name || p.id,
          }));
    return [...new Map([...placed, ...fixtures].map((p) => [p.id, p])).values()];
  };
  const targetsByDistance = () =>
    allTargets().sort(
      (a, b) => Math.hypot(actor.x - a.x, actor.z - a.z) - Math.hypot(actor.x - b.x, actor.z - b.z),
    );
  function refresh() {
    nav.replaceChildren();
    body.replaceChildren();
    note.textContent = '';
    for (const page of ['Actions', 'Pockets', 'Places', 'Journal']) {
      const b = button(page, () => {
        tab = page;
        refresh();
      });
      b.setAttribute('aria-pressed', String(tab === page));
      nav.append(b);
    }
    const account = world.living?.account(actor);
    const catalog = world.living?.state.items || {};
    const itemName = (id) => catalog[id]?.name ?? words(id);
    if (tab === 'Places') {
      const search = el('input');
      search.type = 'search';
      search.placeholder = 'Find a destination';
      search.setAttribute('aria-label', 'Find a destination');
      search.oninput = () => {
        for (const row of body.querySelectorAll('[data-destination]'))
          row.hidden = !row.textContent.toLowerCase().includes(search.value.toLowerCase());
      };
      body.append(search, el('p', 'Choose a destination to walk there. Move with the keyboard to stop.'));
      for (const target of targetsByDistance()) {
        const row = button((target.name || words(target.id)) + ' · ' + bearing(actor, target), () => {
          const action = { type: 'walk', targetId: target.id };
          const result =
            actor === world.player ? world.request(actor.id, action) : world.inviteAction(actor.id, action);
          if (!result.ok) {
            note.textContent = result.reason;
            return;
          }
          tracking = { target, traveller: actor };
          dialog.close();
          update();
        });
        row.title = 'Walk here';
        row.dataset.destination = target.id;
        body.append(row);
      }
      return;
    }
    if (tab === 'Journal') {
      body.append(el('h3', 'Day ' + world.day + ' · ' + formatTime(world.clock.minutes)));
      const entries = [...(account?.journal ?? [])].map((x) => itemName(x));
      body.append(el('p', entries.length ? entries.join(' · ') : 'Your first find will appear here.'));
      for (const [id, score] of Object.entries(account?.relationships ?? {}))
        body.append(
          el('p', (world.actor(id) ? displayName(world.actor(id)) : id) + ' · Friendship ' + score),
        );
      for (const f of world.living?.state.favours ?? [])
        body.append(el('p', words(f.item) + ' · ' + f.status));
      for (const m of account?.mail || [])
        body.append(el('p', m.body || m.text || m.message || m.subject || words(m.item)));
      const purchases = world.living.state.orders.filter((order) => order.owner === actor.id);
      if (purchases.length) body.append(el('h3', 'Market orders'));
      for (const order of purchases)
        body.append(
          el(
            'p',
            itemName(order.itemId) +
              ' · ' +
              (order.due <= world.time
                ? 'Ready for pickup'
                : 'Due in ' + Math.ceil(order.due - world.time) + ' seconds'),
          ),
        );
      const receipts = world.living.state.ledger
        .filter((entry) => entry.actorId === actor.id)
        .slice(-12)
        .reverse();
      if (receipts.length) body.append(el('h3', 'Recent receipts'));
      for (const r of receipts)
        body.append(
          el(
            'p',
            'Day ' +
              r.day +
              ' · ' +
              words(r.type) +
              ' · ' +
              itemName(r.itemId) +
              ' · ' +
              (r.coins > 0 ? '+' : '') +
              r.coins +
              ' coins · Balance ' +
              r.balance,
          ),
        );
      return;
    }
    if (tab === 'Pockets') {
      body.append(
        el('h3', displayName(actor) + ' · ' + (account?.balance ?? 0) + ' coins'),
        el('p', 'Energy ' + (account?.energy ?? 0)),
      );
      for (const item of account?.pockets || []) {
        const id = item.definitionId;
        const row = el('div', undefined, 'pocket-row');
        row.append(
          itemIcon(catalog[id]),
          itemName(id) +
            ' ×' +
            item.count +
            (item.durability == null ? '' : ' · ' + item.durability + ' uses') +
            (account.held === item.id ? ' · Equipped' : ''),
        );
        body.append(row);
      }
      return;
    }
    const label = el('label', 'Choose who acts ');
    const actors = [world.player, ...world.residents.filter((r) => world.canTalk(r.id))];
    if (!actors.includes(actor)) actor = world.player;
    const selector = el('select');
    for (const person of actors)
      selector.add(new Option(displayName(person), person.id, false, actor === person));
    selector.onchange = () => {
      actor = actors.find((a) => a.id === selector.value);
      refresh();
    };
    label.append(selector);
    body.append(label);
    const targets = new Map(allTargets().map((t) => [t.id, t.name || words(t.id)]));
    const groups = new Map();
    for (const action of world.actions(actor.id)) {
      const key = action.targetId || actor.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(action);
    }
    if ([...groups.values()].reduce((n, rows) => n + rows.length, 0) > 20) {
      const search = el('input');
      search.type = 'search';
      search.placeholder = 'Find an action or item';
      search.setAttribute('aria-label', search.placeholder);
      search.oninput = () => {
        for (const group of body.querySelectorAll('.guide-actions')) {
          const buttons = group.querySelectorAll('button');
          for (const b of buttons)
            b.hidden = !b.textContent.toLowerCase().includes(search.value.toLowerCase());
          group.hidden = [...buttons].every((b) => b.hidden);
        }
      };
      body.append(search);
    }
    const ordered = [...groups].sort(
      ([a], [b]) => Number(a === 'life:pockets') - Number(b === 'life:pockets'),
    );
    for (const [id, actions] of ordered) {
      const group = el('div', undefined, 'guide-actions');
      group.append(
        el(
          'h3',
          targets.get(id) ||
            (id === 'life:pockets' ? 'Pockets' : null) ||
            (id.startsWith('town/self/') ? 'Movement and furnishings' : null) ||
            (id.startsWith('life:person-') && world.actor(id.slice(12))
              ? displayName(world.actor(id.slice(12)))
              : null) ||
            (id === actor.id ? 'Personal actions' : words(id)),
        ),
      );
      for (const action of actions) {
        const b = button(action.label || words(action.type), () => {
          const result =
            actor === world.player ? world.request(actor.id, action) : world.inviteAction(actor.id, action);
          const reason = result?.reason ?? actor.lastOutcome?.reason ?? action.label;
          if (result === false || result?.ok === false) {
            note.textContent = reason;
            return;
          }
          dialog.close();
          notify(displayName(actor) + ' · ' + reason);
        });
        if (action.available === false && action.requiredTool)
          b.title = 'Requires ' + itemName(action.requiredTool);
        b.dataset.verb = action.type;
        b.dataset.target = id;
        group.append(b);
      }
      body.append(group);
    }
    if (!groups.size) body.append(el('p', 'Walk closer to a town fixture or open Places to find one.'));
  }
  function useNearby() {
    if (!nearby || dialog.open || busy) return;
    const result = world.request(world.player.id, nearby);
    notify(result.reason);
    nextScan = 0;
  }
  function scanNearby() {
    if (world.time < nextScan) return;
    nextScan = world.time + 0.25;
    const actions = world.actions(world.player.id);
    // Keep time-sensitive inputs immediately available while the town is running.
    const priorities = [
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
    nearby = priorities
      .map((type) => actions.find((a) => a.type === type && a.available !== false))
      .find(Boolean);
    quick.hidden = !nearby;
    if (nearby) {
      const caption = 'X · ' + nearby.label;
      if (quick.textContent !== caption) quick.textContent = caption;
    }
  }
  function update() {
    scanNearby();
    const favour = world.living?.state.favours.find(
      (f) => f.courier === world.player.id && f.status === 'offered',
    );
    if (favour && toggle.dataset.favour !== favour.id) {
      toggle.dataset.favour = favour.id;
      const resident = world.actor(favour.requester);
      notify(
        (resident ? displayName(resident) : 'A neighbour') +
          ' is asking for an apple. Open the notebook to answer.',
      );
    }
    if (tracking && tracking.traveller.mode !== 'walking') {
      const { traveller, target } = tracking;
      const outcome = traveller.lastOutcome;
      if (traveller === world.player && outcome?.action === 'walk' && outcome.status === 'completed')
        arrived?.(target);
      tracking = null;
    }
    pin.hidden = !tracking;
    if (tracking) {
      const { target, traveller } = tracking;
      const who = traveller === world.player ? '' : displayName(traveller) + ' · ';
      pin.textContent = who + (target.name || words(target.id)) + ' · ' + bearing(traveller, target);
    }
  }
  function show() {
    if (dialog.open || busy) return;
    clearInput();
    actor = world.player;
    tab = 'Actions';
    refresh();
    dialog.showModal();
  }
  root.append(dialog);
  if (saveQuit) {
    const save = button('Save & Quit', async () => {
      if (busy) return;
      clearInput();
      busy = true;
      save.disabled = true;
      try {
        await saveQuit();
      } catch (error) {
        notify(error.message);
      } finally {
        busy = false;
        save.disabled = false;
      }
    });
    ui.querySelector('.hud-actions').append(save);
  }
  return {
    dialog,
    show,
    update,
    useNearby,
    get saving() {
      return busy;
    },
    dispose() {
      clearTimeout(timer);
      dialog.remove();
    },
  };
}
