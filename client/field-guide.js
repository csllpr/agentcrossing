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
export function mountDebugMenu(root, world, project, { clearInput, notify, track, onRestart }) {
  const dialog = el('dialog', undefined, 'field-guide');
  dialog.setAttribute('aria-label', 'Debug menu');
  const head = el('header');
  head.append(el('h2', 'Debug menu'));
  if (onRestart) {
    head.append(
      button('Restart playtest', () => {
        dialog.close();
        onRestart();
      }),
    );
  }
  const close = button('Close', () => dialog.close());
  close.autofocus = true;
  head.append(close);
  const nav = el('nav'),
    body = el('section'),
    note = el('p', '', 'guide-feedback');
  nav.setAttribute('aria-label', 'Debug tools');
  note.setAttribute('role', 'status');
  const pinLabel = el('label', undefined, 'trace-option');
  const pin = el('input');
  pin.type = 'checkbox';
  pinLabel.append(pin, ' Show trace during play');
  pinLabel.hidden = true;
  const overlay = el('pre', undefined, 'live-trace');
  overlay.setAttribute('aria-label', 'Live simulation trace');
  overlay.hidden = true;
  pin.onchange = () => {
    overlay.hidden = !pin.checked;
    if (pin.checked) overlay.scrollTop = overlay.scrollHeight;
  };
  dialog.append(head, nav, pinLabel, body, note);
  let actor = world.player,
    tab = 'Actions',
    traceTail;
  const trace = el('pre', undefined, 'debug-trace');
  for (const page of ['Actions', 'Pockets', 'Places', 'Journal', 'Trace']) {
    nav.append(
      button(page, () => {
        tab = page;
        refresh();
      }),
    );
  }
  const displayName = (a) =>
    a === world.player
      ? 'You'
      : a.name || project.characters.find((c) => c.id === a.characterId)?.name || a.id;
  const allTargets = () =>
    world.targets(actor).map((target) => ({
      ...target,
      name: target.name || project.assets.find((asset) => asset.id === target.assetId)?.name || target.id,
    }));
  const targetsByDistance = () =>
    allTargets().sort(
      (a, b) => Math.hypot(actor.x - a.x, actor.z - a.z) - Math.hypot(actor.x - b.x, actor.z - b.z),
    );
  function refresh() {
    body.replaceChildren();
    body.scrollTop = 0;
    note.textContent = '';
    for (const b of nav.children) b.setAttribute('aria-pressed', String(tab === b.textContent));
    pinLabel.hidden = tab !== 'Trace';
    if (tab === 'Trace') {
      body.append(trace);
      renderTrace();
      body.scrollTop = body.scrollHeight;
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
          dialog.close();
          track(target, actor);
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
    body.append(el('p', `${actor.id} · ${actor.mode} · X ${actor.x.toFixed(1)}, Z ${actor.z.toFixed(1)}`));
    const targets = new Map(allTargets().map((t) => [t.id, t.name || words(t.id)]));
    const groups = new Map();
    for (const action of world.actions(actor.id)) {
      if (action.type === 'set-appearance') continue;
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
  function renderTrace() {
    trace.textContent =
      world.trace
        .map(({ time, kind, ...details }) => time.toFixed(2) + 's ' + kind + '  ' + JSON.stringify(details))
        .join('\n') || 'No events recorded.';
    overlay.textContent = trace.textContent;
    traceTail = world.trace.at(-1);
  }
  function update() {
    if (((dialog.open && tab === 'Trace') || pin.checked) && traceTail !== world.trace.at(-1)) {
      const atEnd = body.scrollTop + body.clientHeight >= body.scrollHeight - 2;
      renderTrace();
      if (atEnd) body.scrollTop = body.scrollHeight;
      if (pin.checked) overlay.scrollTop = overlay.scrollHeight;
    }
  }
  function show() {
    if (dialog.open) return;
    clearInput();
    actor = world.player;
    tab = 'Actions';
    refresh();
    dialog.showModal();
  }
  root.append(overlay, dialog);
  return {
    dialog,
    show,
    update,
    dispose() {
      dialog.remove();
      overlay.remove();
    },
  };
}
