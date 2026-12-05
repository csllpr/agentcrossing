import { specimenIds } from '../content/living.js';
import { appearanceFields } from '../content/appearance.js';
import { POCKET_LIMIT } from '../sim/pockets.js';
import { itemIcon } from './item-icons.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const pocketVerbs = {
  equip: 'Equip',
  stow: 'Stow',
  'set-appearance': 'Dye',
  eat: 'Eat',
  unwrap: 'Unwrap',
  place: 'Place',
  split: 'Split stack',
  stack: 'Combine stacks',
  drop: 'Drop',
};

function appliesToStack(action, stack, held) {
  if (action.type === 'place') return action.item === stack.definitionId;
  if (action.type === 'set-appearance') return action.targetId === 'pocket/' + stack.id;
  if (action.targetId !== 'life:pockets') return false;
  if (action.type === 'stow') return stack.id === held;
  if (action.type === 'unwrap') return stack.definitionId === 'present';
  return action.instanceId === stack.id || action.itemId === stack.definitionId;
}

function dyeLabel(dye) {
  const label = element('span', 'pb-dye');
  if (dye.color) {
    const swatch = element('i', 'style-swatch');
    swatch.style.backgroundColor = dye.color;
    label.append(swatch);
  }
  label.append(dye.label);
  return label;
}

export function renderPockets(body, world, run) {
  const account = world.living.account(world.player);
  const items = world.living.state.items;
  const actions = world.actions(world.player.id);
  const dyes = new Map();
  for (const subject of world.customization.subjects(world.player)) {
    if (!subject.instanceId) continue;
    const field = appearanceFields(subject.model).find((f) => f.key === 'dyeColor');
    const dye = field?.options.find((o) => o.id === subject.selection.dyeColor);
    if (dye) dyes.set(subject.instanceId, { ...dye, color: dye.color || subject.asset.recipe?.metal });
  }
  const page = element('div', 'pb-pockets');
  const balance = element('dl', 'pb-balance');
  for (const [name, value] of [
    ['Coins', account.balance],
    ['Energy', account.energy],
    ['Slots used', account.pockets.length + ' / ' + POCKET_LIMIT],
  ]) {
    const stat = element('div');
    stat.append(element('dt', '', name), element('dd', '', value));
    balance.append(stat);
  }
  page.append(balance);
  const wardrobe = actions.find(
    (a) => a.type === 'set-appearance' && a.targetId === 'town/self/' + world.player.id,
  );
  if (wardrobe) {
    const entry = element('button', 'pb-wardrobe', 'Open wardrobe');
    entry.type = 'button';
    entry.dataset.verb = wardrobe.type;
    entry.dataset.target = wardrobe.targetId;
    entry.onclick = () => run(wardrobe);
    page.append(entry);
  }
  body.replaceChildren(page);
  if (!account.pockets.length) {
    page.append(element('p', 'pb-empty', 'Your pockets are empty.'));
    return;
  }

  const detail = element('section', 'pb-detail');
  detail.setAttribute('aria-label', 'Selected item');
  const grid = element('div', 'pb-grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Pocket items');
  page.append(detail, grid);

  function select(stack) {
    body.dataset.pocketSelection = stack.id;
    for (const tile of grid.children)
      tile.setAttribute('aria-pressed', String(tile.dataset.pocketInstance === stack.id));

    const definition = items[stack.definitionId];
    const description = element('div', 'pb-description');
    const details = [stack.count + (stack.count === 1 ? ' in pocket' : ' in stack')];
    if (stack.durability !== undefined)
      details.push(stack.durability ? stack.durability + ' uses left' : 'Broken');
    if (account.held === stack.id) details.push('Equipped');
    description.append(element('h3', '', definition.name), element('p', '', details.join(' · ')));
    if (dyes.has(stack.id)) description.append(dyeLabel(dyes.get(stack.id)));
    const illustration = element('span', 'pb-illustration');
    illustration.append(itemIcon(definition));
    detail.replaceChildren(illustration, description);
    const choices = element('div', 'pb-choices');
    for (const [verb, label] of Object.entries(pocketVerbs)) {
      const action = actions.find((a) => a.type === verb && appliesToStack(a, stack, account.held));
      if (!action) continue;
      const caption = verb === 'drop' && stack.count > 1 ? 'Drop stack' : label;
      const button = element('button', '', caption);
      button.type = 'button';
      button.dataset.verb = verb;
      button.dataset.target = action.targetId;
      const fullLabel = action.label.startsWith(caption) ? action.label : caption + ' · ' + definition.name;
      button.setAttribute('aria-label', fullLabel);
      button.title = fullLabel;
      button.disabled = action.available === false || (verb === 'equip' && stack.durability === 0);
      button.onclick = () => run(action);
      choices.append(button);
    }
    if (choices.childElementCount) detail.append(choices);
  }

  for (const stack of account.pockets) {
    const definition = items[stack.definitionId];
    const tile = element('button', 'pb-slot');
    tile.type = 'button';
    tile.dataset.pocketInstance = stack.id;
    tile.append(itemIcon(definition), element('span', 'pb-slot-name', definition.name));
    const dye = dyes.get(stack.id);
    if (dye) tile.append(dyeLabel(dye));
    if (stack.count > 1) tile.append(element('span', 'pb-count', '×' + stack.count));
    if (account.held === stack.id) {
      const mark = element('span', 'pb-held', '✓');
      mark.setAttribute('aria-hidden', 'true');
      tile.append(mark);
      tile.setAttribute('aria-label', [definition.name, dye?.label, 'equipped'].filter(Boolean).join(', '));
    }
    tile.onclick = (event) => {
      select(stack);
      if (event.detail === 0) detail.querySelector('button:enabled')?.focus();
    };
    grid.append(tile);
  }
  select(
    account.pockets.find((stack) => stack.id === body.dataset.pocketSelection) ||
      account.pockets.find((stack) => stack.id === account.held) ||
      account.pockets[0],
  );
}

function journalSection(page, title, count) {
  const section = element('section', 'pb-section');
  const header = element('div', 'pb-section-heading');
  header.append(element('h3', '', title));
  if (count !== undefined) header.append(element('small', '', count));
  section.append(header);
  page.append(section);
  return section;
}

function journalEntry(section, title, detail, illustration) {
  const row = element('div', 'pb-entry');
  if (illustration) row.append(itemIcon(illustration));
  const copy = element('div');
  copy.append(element('strong', '', title), element('p', '', detail));
  row.append(copy);
  section.append(row);
}

export function renderJournal(body, world, project) {
  const { player } = world;
  const account = world.living.account(player);
  const { items, recipes, museum, orders, ledger, favours } = world.living.state;
  const nameOf = (id) => {
    const actor = world.actor(id);
    return actor?.name || project.characters.find((c) => c.id === actor?.characterId)?.name || id;
  };
  const page = element('div', 'pb-journal');
  body.replaceChildren(page);
  const finds = journalSection(
    page,
    'Field collection',
    account.journal.length + ' / ' + specimenIds.length + ' recorded',
  );
  const shelf = element('div', 'pb-shelf');
  for (const id of specimenIds) {
    const found = account.journal.includes(id);
    const specimen = element('div', 'pb-specimen');
    const state = [found ? 'Recorded' : 'Unrecorded'];
    if (museum[id]) state.push('On display');
    specimen.classList.toggle('pb-undiscovered', !found);
    specimen.append(
      itemIcon(items[id]),
      element('strong', '', items[id].name),
      element('small', '', state.join(' · ')),
    );
    shelf.append(specimen);
  }
  finds.append(shelf);

  const errands = favours.filter((f) => f.courier === player.id || f.requester === player.id);
  if (errands.length) {
    const section = journalSection(page, 'Neighbour favours');
    for (const f of errands.toReversed()) {
      const incoming = f.courier === player.id;
      const who = nameOf(incoming ? f.requester : f.courier);
      const item = items[f.item];
      const status = {
        offered: 'Awaiting a reply',
        accepted: 'In progress',
        declined: 'Declined',
        delivered: 'Delivered',
      };
      journalEntry(section, item.name + (incoming ? ' for ' : ' from ') + who, status[f.status], item);
    }
  }
  if (account.mail.length) {
    const section = journalSection(page, 'Postcards');
    for (const letter of account.mail.toReversed())
      journalEntry(section, 'From ' + nameOf(letter.from), letter.body);
  }
  const bonds = Object.entries(account.relationships);
  if (bonds.length) {
    const section = journalSection(page, 'Friendships');
    for (const [id, value] of bonds) journalEntry(section, nameOf(id), 'Friendship ' + value);
  }
  if (account.recipes.length) {
    const section = journalSection(page, 'Learned recipes', account.recipes.length);
    for (const id of account.recipes) {
      const recipe = recipes[id];
      const ingredients = Object.entries(recipe.inputs).map(([id, n]) => n + ' × ' + items[id].name);
      journalEntry(section, recipe.name, ingredients.join(' · '), items[recipe.output]);
    }
  }
  const purchases = orders.filter((o) => o.owner === player.id);
  if (purchases.length) {
    const section = journalSection(page, 'Market orders');
    for (const order of purchases) {
      const item = items[order.itemId];
      const seconds = Math.ceil(order.due - world.time);
      const delivery = seconds <= 0 ? 'Ready to collect at the market' : 'At the market in ' + seconds + 's';
      journalEntry(section, item.name, delivery, item);
    }
  }
  const receipts = ledger
    .filter((r) => r.actorId === player.id)
    .slice(-12)
    .reverse();
  if (receipts.length) {
    const section = journalSection(page, 'Recent receipts');
    const verbs = { buy: 'Bought', sell: 'Sold', order: 'Ordered', collect: 'Collected', redeem: 'Redeemed' };
    for (const r of receipts) {
      const item = items[r.itemId];
      const amount = (r.coins > 0 ? '+' : '') + r.coins;
      journalEntry(
        section,
        verbs[r.type] + ' ' + item.name,
        'Day ' + r.day + ' · ' + amount + ' coins · Balance ' + r.balance,
        item,
      );
    }
  }
}
