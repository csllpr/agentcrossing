import { distance, WATER_RANGE } from '../sim/spatial.js';
import { itemIcon } from './item-icons.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}
function button(className, label, click) {
  const node = element('button', className, label);
  node.type = 'button';
  node.onclick = click;
  return node;
}
function residentName(project, resident) {
  return resident.name || project.characters.find((c) => c.id === resident.characterId)?.name || 'Neighbour';
}
export function playerText(world, project, text) {
  const names = new Map(world.residents.map((r) => [r.id, residentName(project, r)]));
  return String(text ?? '').replace(/[\w-]+/g, (word) => names.get(word) ?? word);
}
function placeName(place, world, project) {
  if (place.kind === 'bank')
    return (
      place.name +
      ' · ' +
      (place.alongX ? (place.side === 1 ? 'east' : 'west') : place.side === 1 ? 'south' : 'north') +
      ' bank'
    );
  if (place.kind === 'cliff') return place.name + ' · ' + (place.side === 1 ? 'south' : 'north') + ' end';
  const placement =
    place.house && place.kind === 'door' ? world.placements.find((p) => p.id === place.house) : place;
  const assetName = project.assets.find((a) => a.id === placement?.assetId)?.name;
  if (place.kind === 'door' && place.name === 'Cottage door') return assetName || place.name;
  return place.name || assetName || 'Town landmark';
}
const placeItems = {
  orchard: 'apple',
  quarry: 'ore',
  patch: 'crop',
  dig: 'shovel',
  workshop: 'chair',
  kitchen: 'dish',
  shop: 'seed',
  stream: 'fish',
  meadow: 'bug',
  balloon: 'present',
  museum: 'fossil',
  green: 'daisy',
  'flower-bed': 'rose',
  council: 'festival-token',
  ferry: 'ticket',
  return: 'ticket',
  shells: 'shell',
  wardrobe: 'dye',
  cliff: 'ladder',
  bank: 'pole',
  lamp: 'lamp',
  'blue-chair': 'blue-chair',
  chair: 'chair',
  table: 'table',
  fence: 'fence-kit',
};
function placeMark(place, world) {
  const key = place.kind === 'loose' ? place.stack.definitionId : placeItems[place.kind || place.assetId];
  const mark = element('span', 'pa-mark');
  mark.setAttribute('aria-hidden', 'true');
  if (key && world.living.state.items[key]) mark.append(itemIcon(world.living.state.items[key]));
  else {
    mark.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  }
  return mark;
}
function nearestDistrict(map, target) {
  const starts = map.testStarts || [];
  return starts.reduce(
    (best, stop) => (!best || distance(stop, target) < distance(best, target) ? stop : best),
    null,
  )?.name;
}
export function bearing(player, target) {
  if (distance(player, target) < 0.5) return 'Here';
  const index = Math.round((Math.atan2(target.x - player.x, player.z - target.z) * 4) / Math.PI);
  return (
    Math.round(distance(player, target)) +
    ' m ' +
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(index + 8) % 8]
  );
}

// Scenery can have several approach targets. Offer the door or service counter where the actual interaction happens.
function destinations(world, project) {
  const outdoors = world.player.location === 'outdoors';
  const seen = new Map();
  const places = world
    .targets(world.player)
    .filter((t) => (t.kind ? t.kind !== 'lodge' : t.assetId === 'flower-bed'));
  const rows = places.map((target) => {
    const district = outdoors && nearestDistrict(world.map, target);
    const name = placeName(target, world, project);
    const key = [district, name].join('|');
    seen.set(key, (seen.get(key) || 0) + 1);
    return { target, name, district, key };
  });
  const indices = new Map();
  for (const row of rows) {
    if (seen.get(row.key) > 1) {
      const i = (indices.get(row.key) || 0) + 1;
      indices.set(row.key, i);
      row.name += ' ' + i;
    }
  }
  return rows.sort((a, b) => distance(world.player, a.target) - distance(world.player, b.target));
}
export function renderPlaces(body, world, project, walkTo) {
  const view = element('div', 'pa-view');
  const filter = element('input', 'pa-search');
  filter.type = 'search';
  filter.placeholder = 'Find a place';
  filter.setAttribute('aria-label', 'Find a destination');
  const hint = element('p', 'pa-tip', 'Choose a place to walk there. Move to stop along the way.');
  const list = element('div', 'pa-places');
  const rows = destinations(world, project).map(({ target, name, district }) => {
    const row = button('pa-place', '', () => walkTo({ ...target, name }));
    row.dataset.destination = target.id;
    const copy = element('span', 'pa-place-copy');
    copy.append(element('strong', '', name));
    if (district) copy.append(element('small', '', district));
    const arrow = element('span', 'pa-arrow', '›');
    arrow.setAttribute('aria-hidden', 'true');
    row.append(
      placeMark(target, world),
      copy,
      element('span', 'pa-range', bearing(world.player, target)),
      arrow,
    );
    list.append(row);
    return { row, text: (name + ' ' + (district || '')).toLowerCase() };
  });
  const empty = element(
    'p',
    'pa-tip',
    rows.length ? 'No places match your search.' : 'There are no destinations in this area.',
  );
  empty.hidden = rows.length > 0;
  filter.oninput = () => {
    const query = filter.value.toLowerCase().trim();
    for (const { row, text } of rows) row.hidden = !text.includes(query);
    empty.hidden = rows.some(({ row }) => !row.hidden);
  };
  view.append(filter, hint, list, empty);
  body.replaceChildren(view);
}

const marketModes = { buy: 'Buy', sell: 'Sell', order: 'Order', collect: 'Collect', quote: 'Prices' };
function marketList(body, section, actions, actionButton) {
  const select = element('select', 'pa-select');
  select.setAttribute('aria-label', 'Market activity');
  for (const [type, label] of Object.entries(marketModes))
    if (actions.some((a) => a.type === type)) select.add(new Option(label, type));
  if ([...select.options].some((o) => o.value === body.dataset.marketActivity))
    select.value = body.dataset.marketActivity;
  const tools = element('div', 'pa-market-tools');
  tools.append(select);
  for (const a of actions.filter((a) => !Object.hasOwn(marketModes, a.type))) tools.append(actionButton(a));
  const list = element('div', 'pa-offers');
  const update = () => {
    body.dataset.marketActivity = select.value;
    list.replaceChildren(...actions.filter((a) => a.type === select.value).map(actionButton));
  };
  select.onchange = update;
  update();
  section.append(tools, list);
}
function localAction(action) {
  return !action.targetId?.startsWith('pocket/') && (action.targetId !== 'life:pockets' || action.type === 'surface');
}
function selfAction(action) {
  return action.targetId?.startsWith('town/self/');
}
function grouping(action, world, targetMap, project) {
  const { targetId, type } = action;
  if (type === 'set-appearance' && selfAction(action)) return { key: 'wardrobe', name: 'Wardrobe' };
  const resident =
    world.actor(targetId) ||
    (targetId?.startsWith('life:person-') && world.actor(targetId.slice('life:person-'.length)));
  if (resident) return { key: resident.id, name: residentName(project, resident) };
  const place = targetMap.get(targetId);
  if (place) return { key: targetId, name: placeName(place, world, project), place };
  if (type === 'pace' || type === 'stand' || type === 'get-up') return { key: 'movement', name: 'Movement' };
  if (type === 'place') return { key: 'furnishings', name: 'Furnishings' };
  if (selfAction(action)) return { key: 'building', name: 'Town improvements' };
  return { key: 'activity', name: 'Current activity' };
}
function addInvitations(view, world, project, targets, invite) {
  for (const resident of world.residents.filter((r) => world.canTalk(r.id))) {
    const actions = world
      .actions(resident.id)
      .filter(
        (a) =>
          a.targetId &&
          localAction(a) &&
          (!selfAction(a) || a.type === 'set-appearance') &&
          !a.targetId.startsWith('life:person-') &&
          a.type !== 'talk' &&
          a.available !== false,
      );
    if (!actions.length) continue;
    const name = residentName(project, resident);
    const details = element('details', 'pa-invitation');
    details.dataset.invitationFor = resident.id;
    const summary = element('summary', '', 'Invite ' + name + ' to an activity');
    const picker = element('select', 'pa-select');
    picker.setAttribute('aria-label', 'Activity for ' + name);
    actions.forEach((a, index) => {
      const target = targets.get(a.targetId);
      picker.add(
        new Option(
          (target ? placeName(target, world, project) + ' · ' : '') + playerText(world, project, a.label),
          index,
        ),
      );
    });
    const send = button('pa-cta', 'Invite ' + name, () => invite(resident.id, actions[picker.value]));
    details.append(summary, picker, send);
    view.append(details);
  }
}
export function renderActivities(body, world, project, run, invite, openPlaces) {
  const view = element('div', 'pa-view');
  const targets = new Map(world.targets(world.player).map((t) => [t.id, t]));
  const actions = world.actions(world.player.id).filter(localAction);
  const groups = new Map();
  // Put the fixtures and neighbours the player walked up to before always-available personal options.
  const ordered = actions.sort((a, b) => Number(selfAction(a)) - Number(selfAction(b)));
  for (const action of ordered) {
    const group = grouping(action, world, targets, project);
    if (!groups.has(group.key)) groups.set(group.key, { ...group, actions: [] });
    groups.get(group.key).actions.push(action);
  }
  function actionButton(action) {
    const label = playerText(world, project, action.label);
    const node = button('pa-offer', '', () => run(action));
    node.dataset.verb = action.type;
    node.dataset.target = action.targetId ?? '';
    if (action.itemId && world.living.state.items[action.itemId])
      node.append(itemIcon(world.living.state.items[action.itemId]));
    const text = element('span', 'pa-offer-copy', label);
    node.append(text);
    if (action.available === false) {
      node.disabled = true;
      const tool = world.living.state.items[action.requiredTool];
      text.append(element('small', '', tool ? 'Equip ' + tool.name + ' in Pockets' : 'Unavailable'));
    }
    return node;
  }
  const bed =
    world.player.location === 'outdoors' &&
    world.placements.find(
      (p) => p.assetId === 'flower-bed' && !p.wet && world.distanceTo(world.player, p.id) <= WATER_RANGE,
    );
  if (
    bed &&
    !actions.some((a) => a.type === 'water' && a.targetId === bed.id) &&
    !world.conversationResident &&
    !world.town.blocked(world.player) &&
    !['walking', 'watering'].includes(world.player.mode)
  ) {
    view.append(element('p', 'pa-tip', 'Equip a working watering can in Pockets to water the flower bed.'));
  } else if (world.conversationResident && !actions.length) {
    view.append(
      element('p', 'pa-tip', 'Finish the conversation and move closer to exchange items or favours.'),
    );
  } else if (!actions.some((a) => !selfAction(a) || a.type === 'stand' || a.type === 'get-up')) {
    const empty = element('div', 'pa-empty');
    empty.append(element('p', '', 'Walk up to a neighbour or a place to interact.'));
    if (openPlaces) empty.append(button('pa-cta', 'Find a place', openPlaces));
    view.append(empty);
  }
  for (const { name, place, actions: offers } of groups.values()) {
    const section = element('section', 'pa-group');
    const title = element('h3', 'pa-group-title');
    if (place) title.append(placeMark(place, world));
    title.append(name);
    section.append(title);
    if (place?.kind === 'shop') marketList(body, section, offers, actionButton);
    else {
      const list = element('div', 'pa-offers');
      list.append(...offers.map(actionButton));
      section.append(list);
    }
    view.append(section);
  }
  if (invite) addInvitations(view, world, project, targets, invite);
  body.replaceChildren(view);
}
