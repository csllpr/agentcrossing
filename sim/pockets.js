export const POCKET_LIMIT = 18;
export const STACK_LIMIT = 10;
export const good = (reason) => ({ ok: true, reason });
export const refusal = (reason) => ({ ok: false, reason });
export const countOf = (pockets, id) =>
  pockets.reduce((n, s) => n + (s.definitionId === id ? s.count : 0), 0);

export function pocketStore(state) {
  const account = (actor) => state.actors[actor.id];
  const equipped = (actor) => account(actor).pockets.find((s) => s.id === account(actor).held) || null;
  function insert(pockets, definitionId, amount, allocate) {
    const def = state.items[definitionId];
    if (!def) return false;
    for (const stack of pockets) {
      if (def.durability || stack.definitionId !== definitionId) continue;
      const added = Math.min(amount, STACK_LIMIT - stack.count);
      stack.count += added;
      amount -= added;
      if (!amount) return true;
    }
    while (amount > 0 && pockets.length < POCKET_LIMIT) {
      const count = Math.min(def.durability ? 1 : STACK_LIMIT, amount);
      pockets.push({
        id: allocate(),
        definitionId,
        count,
        ...(def.durability ? { durability: def.durability } : {}),
      });
      amount -= count;
    }
    return !amount;
  }
  function trade(actor, { take = {}, give = {}, coins = 0 }) {
    const a = account(actor);
    if (!a || !Number.isSafeInteger(coins) || !Number.isSafeInteger(a.balance + coins))
      return refusal('Invalid payment.');
    if (a.balance + coins < 0) return refusal('Earn more coins by selling at the market.');
    const pockets = structuredClone(a.pockets);
    let next = state.next;
    for (const [id, n] of [...Object.entries(take), ...Object.entries(give)]) {
      if (!Number.isSafeInteger(n) || n < 1 || !Object.hasOwn(state.items, id))
        return refusal('Unknown item or quantity.');
    }
    for (const [id, n] of Object.entries(take)) {
      if (countOf(pockets, id) < n) return refusal('Requires ' + n + ' × ' + state.items[id].name + '.');
      let left = n;
      for (const stack of pockets.filter((s) => s.definitionId === id)) {
        const amount = Math.min(stack.count, left);
        stack.count -= amount;
        left -= amount;
        if (!stack.count) pockets.splice(pockets.indexOf(stack), 1);
        if (!left) break;
      }
    }
    for (const [id, n] of Object.entries(give)) {
      if (!insert(pockets, id, n, () => 'item-' + ++next))
        return refusal('Pockets full. Store or drop an item first.');
    }
    state.next = next;
    a.pockets = pockets;
    a.balance += coins;
    if (!equipped(actor)) a.held = null;
    return good('Transferred.');
  }
  function wear(actor) {
    const s = equipped(actor);
    if (s?.durability > 0) s.durability--;
    return s?.durability === 0 ? ' Your ' + state.items[s.definitionId].name + ' broke.' : '';
  }
  return { account, equipped, trade, wear };
}

// Transfers of owned items preserve instance ID and remaining tool life.
export function receive(account, stack) {
  if (account.pockets.length >= POCKET_LIMIT) {
    const merge = account.pockets.find(
      (s) =>
        s.definitionId === stack.definitionId &&
        s.durability === undefined &&
        s.count + stack.count <= STACK_LIMIT,
    );
    if (!merge) return refusal('Pockets full. Store or drop an item first.');
    merge.count += stack.count;
  } else account.pockets.push(stack);
  return good('Received ' + stack.count + ' item' + (stack.count === 1 ? '' : 's') + '.');
}
