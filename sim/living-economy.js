import { good, refusal, receive, countOf } from './pockets.js';

function selectTool(ctx, actor, id) {
  const held = ctx.equipped(actor);
  if ((ctx.state.items[held?.definitionId]?.heldForm || held?.definitionId) !== id)
    return refusal('Equip the ' + ctx.fmt(id) + ' from your pockets.');
  if (!held.durability)
    return refusal('Your ' + ctx.fmt(id) + ' is broken. Buy a replacement at the market.');
}
export function withTool(ctx, actor, id, fn) {
  const blocked = selectTool(ctx, actor, id);
  if (blocked) return blocked;
  const result = fn();
  if (result.ok) result.reason += ctx.wear(actor);
  return result;
}
function drop(ctx, actor, id, count) {
  ctx.state.ground.push({
    id: 'life:drop-' + ++ctx.state.next,
    x: actor.x + 0.15,
    z: actor.z,
    location: 'outdoors',
    stack: { id: ctx.nextId(), definitionId: id, count },
  });
}
export function storageActions(ctx, actor, storage, add) {
  const a = ctx.account(actor);
  for (const s of a.pockets)
    add(
      'store',
      'Store ' + ctx.fmt(s.definitionId) + ' ×' + s.count,
      () => {
        a.pockets.splice(a.pockets.indexOf(s), 1);
        storage.push(s);
        if (a.held === s.id) a.held = null;
        return good('Stored ' + ctx.fmt(s.definitionId) + '.');
      },
      { instanceId: s.id },
    );
  for (const s of storage)
    add(
      'retrieve',
      'Retrieve ' + ctx.fmt(s.definitionId) + ' ×' + s.count,
      () => {
        const result = receive(a, s);
        if (result.ok) storage.splice(storage.indexOf(s), 1);
        return result;
      },
      { instanceId: s.id },
    );
}
export function economyActions(ctx, actor, t, add) {
  const { state: s, account, trade, fmt, world } = ctx;
  const a = account(actor);
  const exchange = (take, give, reason, change) => {
    const result = trade(actor, { take, give });
    if (!result.ok) return result;
    change?.();
    return good(reason);
  };
  if (t.kind === 'chest') storageActions(ctx, actor, s.storage, add);
  if (t.kind === 'orchard') {
    if (s.trunk === 'tree') {
      add('shake', 'Shake the apple tree', () => {
        if (!s.fruit) return refusal('The branches are bare. Check tomorrow.');
        drop(ctx, actor, 'apple', s.fruit);
        s.fruit = 0;
        return good('Honey apples fell beside you.');
      });
      add('pick', 'Pick one apple', () =>
        s.fruit
          ? exchange({}, { apple: 1 }, 'Picked a honey apple.', () => s.fruit--)
          : refusal('The branches are bare.'),
      );
      add('chop', 'Chop wood', () =>
        withTool(ctx, actor, 'axe', () => {
          if (!s.timber) return refusal('This stump needs replanting.');
          drop(ctx, actor, 'wood', 1);
          if (!--s.timber) {
            s.trunk = 'stump';
            s.fruit = 0;
          }
          return good('A length of wood fell beside you.');
        }),
      );
    }
    if (s.trunk !== 'empty')
      add('uproot', 'Uproot ' + s.trunk, () =>
        withTool(ctx, actor, 'shovel', () => {
          if (a.energy < 1) return refusal('Eat fruit or potage to uproot the tree.');
          return exchange({}, { sapling: 1 }, 'Lifted the roots.', () => {
            a.energy--;
            s.trunk = 'empty';
            s.fruit = 0;
            world.refreshNavigation();
          });
        }),
      );
  }
  if (
    (t.kind === 'orchard' && s.trunk === 'empty') ||
    (t.kind === 'dig' && s.pit.open && s.trunk === 'empty')
  ) {
    add('transplant', 'Transplant apple sapling', () =>
      withTool(ctx, actor, 'shovel', () => {
        if (!a.energy) return refusal('Eat fruit for transplanting energy.');
        return exchange({ sapling: 1 }, {}, 'Replanted the apple tree.', () => {
          a.energy--;
          s.trunk = 'tree';
          s.timber = 3;
          s.fruit = 0;
          if (t.kind === 'dig') {
            const tree = ctx.site('orchard');
            [tree.x, t.x] = [t.x, tree.x];
            [tree.z, t.z] = [t.z, tree.z];
            s.pit.open = false;
          }
          world.refreshNavigation();
        });
      }),
    );
  }
  if (t.kind === 'quarry')
    add('strike', 'Strike the iron outcrop', () =>
      withTool(ctx, actor, 'shovel', () => {
        if (!s.ore) return refusal('This outcrop is exhausted until tomorrow.');
        s.ore--;
        drop(ctx, actor, 'ore', 1);
        return good('A piece of river iron broke free.');
      }),
    );
  if (t.kind === 'dig') {
    if (!s.pit.open)
      add('dig', 'Dig marked earth', () =>
        withTool(ctx, actor, 'shovel', () => {
          s.pit.open = true;
          return good('Opened a planting hole.');
        }),
      );
    else
      add('fill', 'Fill the hole', () => {
        s.pit.open = false;
        return good('Filled the hole.');
      });
    if (s.pit.open && !s.pit.buried)
      for (const id of [
        ...new Set(a.pockets.filter((p) => !s.items[p.definitionId].durability).map((p) => p.definitionId)),
      ]) {
        add(
          'bury',
          'Bury ' + fmt(id),
          () =>
            exchange({ [id]: 1 }, {}, 'Covered the ' + fmt(id) + '.', () => {
              s.pit.buried = id;
              s.pit.open = false;
            }),
          { itemId: id },
        );
      }
    if (s.pit.buried || s.pit.fossil)
      add('excavate', 'Excavate the buried find', () =>
        withTool(ctx, actor, 'shovel', () => {
          const id = s.pit.buried || 'unassessed';
          return exchange({}, { [id]: 1 }, 'Unearthed ' + fmt(id) + '.', () => {
            if (s.pit.buried) s.pit.buried = null;
            else s.pit.fossil = false;
            s.pit.open = true;
          });
        }),
      );
  }
  if (t.kind === 'patch') {
    const p = s.plot;
    if (p.weed)
      add('weed', 'Pull the weeds', () => {
        p.weed = false;
        return good('Soil cleared for planting.');
      });
    if (!p.seed)
      add('sow', 'Sow gold turnips', () =>
        p.weed
          ? refusal('Clear the weeds first.')
          : exchange({ seed: 1 }, {}, 'Sowed turnips. Water on two growing days.', () => {
              p.stage = 0;
              p.seed = true;
            }),
      );
    for (const id of ['daisy', 'rose'])
      if (!p.flowers.includes(id))
        add(
          'plant',
          'Plant ' + fmt(id),
          () =>
            p.weed
              ? refusal('Clear the weeds first.')
              : exchange({ [id]: 1 }, {}, 'Planted ' + fmt(id) + '.', () => p.flowers.push(id)),
          { itemId: id },
        );
    if (!p.wet)
      add('water', 'Water the kitchen garden', () => {
        // The shared request gate checked the equipped instance's water action.
        p.wet = true;
        return good('Soaked the soil for the next growing day.' + ctx.wear(actor));
      });
    if (p.seed && p.stage >= 2)
      add('harvest', 'Harvest turnips', () =>
        exchange({}, { crop: 2 }, 'Harvested two gold turnips.', () => {
          p.stage = 0;
          p.seed = false;
        }),
      );
    for (const id of p.flowers)
      add(
        'pick',
        'Pick ' + fmt(id),
        () =>
          exchange({}, { [id]: 1 }, 'Picked ' + fmt(id) + '.', () =>
            p.flowers.splice(p.flowers.indexOf(id), 1),
          ),
        { itemId: id },
      );
  }
  if (t.kind === 'workshop' || t.kind === 'kitchen') {
    for (const [id, r] of Object.entries(s.recipes).filter(([, r]) => r.station === t.kind)) {
      const ingredients = Object.entries(r.inputs)
        .map(([key, n]) => n + ' ' + fmt(key))
        .join(', ');
      if (!a.recipes.includes(id))
        add(
          'learn',
          'Read recipe for ' + r.name,
          () => {
            a.recipes.push(id);
            return good('Learned ' + r.name + ' (' + ingredients + ').');
          },
          { recipeId: id },
        );
      else
        add(
          id === 'blue-chair' ? 'customize' : t.kind === 'kitchen' ? 'cook' : 'craft',
          r.name + ' · ' + ingredients,
          () => exchange(r.inputs, { [r.output]: 1 }, 'Made ' + r.name + '.'),
          { recipeId: id },
        );
    }
  }
  if (t.kind === 'shop') market(ctx, actor, add);
}
function market(ctx, actor, add) {
  const { state: s, account, fmt, trade, world } = ctx;
  const a = account(actor);
  const priceFor = (id) => s.items[id].price + (id === 'crop' ? (s.day * 3) % 5 : 0);
  function log(type, id, coins) {
    s.merchant.balance -= coins;
    s.ledger.push({
      serial: ++s.next,
      type,
      itemId: id,
      actorId: actor.id,
      providerId: s.merchant.id,
      day: s.day,
      coins,
      balance: a.balance,
    });
  }
  add('browse', 'Read market board', () =>
    good('Gold turnips cost ' + priceFor('crop') + ' coins today. Orders arrive in ten seconds.'),
  );
  for (const [id, n] of Object.entries(s.stock)) {
    const price = priceFor(id);
    add(
      'quote',
      'Quote ' + fmt(id),
      () =>
        good(
          fmt(id) +
            ' costs ' +
            price +
            ' coins. The keeper pays ' +
            Math.max(1, Math.floor(price * 0.65)) +
            ' coins for one. ' +
            n +
            ' in stock.',
        ),
      { itemId: id },
    );
    if (!n) continue;
    for (const type of ['buy', 'order'])
      add(
        type,
        (type === 'buy' ? 'Buy ' : 'Order ') + fmt(id) + ' · ' + price + ' coins (' + n + ' left)',
        () => {
          if (s.stock[id] < 1) return refusal('Sold out. Check again tomorrow.');
          const result = trade(actor, { coins: -price, give: type === 'buy' ? { [id]: 1 } : {} });
          if (!result.ok) return result;
          s.stock[id]--;
          log(type, id, -price);
          if (type === 'order')
            s.orders.push({ id: 'order-' + s.next, itemId: id, owner: actor.id, due: world.time + 10 });
          return good(type === 'buy' ? 'Bought ' + fmt(id) + '.' : 'Order paid. Collect in ten seconds.');
        },
        { itemId: id },
      );
  }
  for (const id of new Set(a.pockets.map((p) => p.definitionId))) {
    const price = Math.max(1, Math.floor(priceFor(id) * 0.65));
    add(
      'sell',
      'Sell ' + fmt(id) + ' · ' + price + ' coins',
      () => {
        if (s.merchant.balance < price) return refusal('The till has too few coins for this sale.');
        const result = trade(actor, { coins: price, take: { [id]: 1 } });
        if (!result.ok) return result;
        log('sell', id, price);
        s.stock[id] = (s.stock[id] || 0) + 1;
        return good('Sold ' + fmt(id) + ' for ' + price + ' coins.');
      },
      { itemId: id },
    );
  }
  for (const order of s.orders.filter((o) => o.owner === actor.id))
    add(
      'collect',
      'Collect ' + fmt(order.itemId),
      () => {
        if (world.time < order.due) return refusal('The parcel is still on its way.');
        const result = trade(actor, { give: { [order.itemId]: 1 } });
        if (!result.ok) return result;
        s.orders.splice(s.orders.indexOf(order), 1);
        log('collect', order.itemId, 0);
        return good('Collected ' + fmt(order.itemId) + '.');
      },
      { instanceId: order.id },
    );
  if (countOf(a.pockets, 'festival-token'))
    add('redeem', 'Redeem festival token for a ferry ticket', () => {
      const result = trade(actor, { take: { 'festival-token': 1 }, give: { ticket: 1 } });
      if (result.ok) log('redeem', 'ticket', 0);
      return result;
    });
}
