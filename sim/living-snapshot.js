import { appearanceModel, validateAppearance } from '../content/appearance.js';
import { lifeStations, specimenIds, marketProvider, waterAppearance } from '../content/living.js';
import { POCKET_LIMIT, STACK_LIMIT } from './pockets.js';

const record = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const natural = (n) => Number.isSafeInteger(n) && n >= 0;
const positive = (n) => natural(n) && n > 0;
const text = (s) => typeof s === 'string' && s.length > 0;
const flag = (v) => typeof v === 'boolean';
const coord = (p) => record(p) && Number.isFinite(p.x) && Number.isFinite(p.z);
const every = (xs, predicate) => Array.isArray(xs) && xs.every(predicate);
const entries = (obj, predicate) => record(obj) && Object.entries(obj).every(([id, v]) => predicate(id, v));
const unique = (values) => new Set(values).size === values.length;
function check(condition, part) {
  if (!condition) throw new Error('Invalid village snapshot: ' + part);
}

// Validate the whole candidate before replacing live state. Owned instance IDs
// have one home, including ground drops and privately stored furnishings.
export function validateLivingSnapshot(s, world, project) {
  check(s?.version === 1, 'unsupported version');
  check(
    natural(s.next) && positive(s.day) && natural(s.random) && s.random <= 0xffffffff,
    'calendar or sequence',
  );
  check(
    entries(
      s.items,
      (id, v) =>
        record(v) &&
        v.id === id &&
        text(v.name) &&
        text(v.icon) &&
        positive(v.price) &&
        (v.actions === undefined || every(v.actions, text)) &&
        (v.durability === undefined || positive(v.durability)),
    ),
    'item catalog',
  );
  const item = (id) => text(id) && Object.hasOwn(s.items, id);
  const actorIds = [world.player, ...world.residents].map((actor) => actor.id);
  const person = (id) => actorIds.includes(id);
  check(
    entries(
      s.recipes,
      (id, r) =>
        text(id) &&
        record(r) &&
        text(r.name) &&
        item(r.output) &&
        ['kitchen', 'workshop'].includes(r.station) &&
        entries(r.inputs, (id, n) => item(id) && positive(n)),
    ),
    'recipes',
  );
  check(
    every(
      s.sites,
      (t) =>
        coord(t) &&
        text(t.name) &&
        Object.hasOwn(lifeStations, t.kind) &&
        t.id === 'life:' + t.kind &&
        Number.isFinite(t.width) &&
        t.width > 0 &&
        Number.isFinite(t.depth) &&
        t.depth > 0 &&
        (!t.placementId || world.placements.some((p) => p.id === t.placementId)) &&
        (!t.water || coord(t.water)) &&
        (!t.footprint ||
          (every(t.footprint, (n) => Number.isFinite(n) && n > 0) && t.footprint.length === 2)),
    ) && unique(s.sites.map((t) => t.id)),
    'facilities',
  );
  const expectedSites = world.living.state.sites;
  check(
    s.sites.length === expectedSites.length &&
      expectedSites.every((expected) => s.sites.some((t) => t.id === expected.id)),
    'missing facility',
  );
  check(s.pouchOwner == null || person(s.pouchOwner), 'pouch owner');
  const issued = (id) => /^item-[1-9]\d*$/.test(id) && Number(id.slice(5)) <= s.next;
  const ids = new Set();
  function stack(v) {
    if (
      !record(v) ||
      !issued(v.id) ||
      ids.has(v.id) ||
      !item(v.definitionId) ||
      !positive(v.count) ||
      v.count > STACK_LIMIT
    )
      return false;
    const max = s.items[v.definitionId].durability;
    if (max !== undefined && (v.count !== 1 || !natural(v.durability) || v.durability > max)) return false;
    if (max === undefined && v.durability !== undefined) return false;
    if (v.appearance !== undefined) {
      const assetId = waterAppearance(world.living.state.items[v.definitionId]);
      const model = appearanceModel(project.assets.find((a) => a.id === assetId));
      if (
        waterAppearance(s.items[v.definitionId]) !== assetId ||
        max === undefined ||
        model !== 'can' ||
        validateAppearance(model, v.appearance).length
      )
        return false;
    }
    ids.add(v.id);
    return true;
  }
  check(record(s.actors) && Object.keys(s.actors).length === actorIds.length, 'actor accounts');
  for (const id of actorIds) {
    const a = s.actors[id];
    check(
      record(a) &&
        natural(a.balance) &&
        natural(a.energy) &&
        every(a.pockets, stack) &&
        a.pockets.length <= POCKET_LIMIT,
      'pockets',
    );
    check(a.held === null || a.pockets.some((v) => v.id === a.held), 'equipment');
    check(
      every(a.recipes, (id) => Object.hasOwn(s.recipes, id)) &&
        every(a.journal, (id) => specimenIds.includes(id)) &&
        entries(a.relationships, (id, n) => person(id) && natural(n)),
      'journal or relationship',
    );
    check(
      every(a.mail, (m) => record(m) && text(m.id) && person(m.from) && text(m.body) && flag(m.read)),
      'postcards',
    );
    check(
      flag(a.swimming) &&
        flag(a.diving) &&
        (!a.diving || (a.swimming && Number.isFinite(a.diveAt))) &&
        (!a.swimming || (coord(a.shore) && Number.isFinite(a.shore.y))),
      'water entry',
    );
    check(
      !a.cast ||
        (Number.isFinite(a.cast.bite) &&
          Number.isFinite(a.cast.expires) &&
          flag(a.cast.hooked) &&
          a.pockets.some(
            (p) => p.id === a.cast.toolId && (s.items[p.definitionId]?.heldForm || p.definitionId) === 'rod',
          )),
      'fishing line',
    );
    check(!a.swing || Number.isFinite(a.swing.expires), 'net');
    check(
      !a.gesture ||
        (text(a.gesture.type) &&
          Number.isFinite(a.gesture.until) &&
          (!a.gesture.find || item(a.gesture.find))),
      'gesture',
    );
  }
  check(
    every(s.storage, stack) && entries(s.chests, (id, items) => text(id) && every(items, stack)),
    'storage',
  );
  check(
    every(s.ground, (g) => coord(g) && text(g.id) && text(g.location) && stack(g.stack)) &&
      unique(s.ground.map((g) => g.id)),
    'ground items',
  );
  if (s.merchant !== undefined)
    check(
      record(s.merchant) &&
        s.merchant.role === 'vendor' &&
        s.merchant.id === 'village-merchant' &&
        natural(s.merchant.balance) &&
        (s.merchant.openingBalance === undefined || natural(s.merchant.openingBalance)),
      'merchant',
    );
  for (const k of ['stock', 'stockQuota'])
    check(
      entries(s[k], (id, n) => item(id) && natural(n)),
      k,
    );
  check(
    every(
      s.orders,
      (o) => record(o) && text(o.id) && item(o.itemId) && person(o.owner) && Number.isFinite(o.due),
    ) && unique(s.orders.map((o) => o.id)),
    'orders',
  );
  check(
    every(
      s.ledger,
      (l) =>
        record(l) &&
        positive(l.serial) &&
        l.serial <= s.next &&
        item(l.itemId) &&
        person(l.actorId) &&
        positive(l.day) &&
        ['buy', 'sell', 'order', 'collect', 'redeem'].includes(l.type) &&
        Number.isSafeInteger(l.coins) &&
        natural(l.balance),
    ),
    'ledger',
  );
  check(unique(s.ledger.map((row) => row.serial)), 'receipt numbers');
  if (s.merchant)
    check(
      s.merchant.balance ===
        (s.merchant.openingBalance ?? marketProvider.balance) - s.ledger.reduce((sum, l) => sum + l.coins, 0),
      'merchant till',
    );
  check(
    every(
      s.favours,
      (f) =>
        record(f) &&
        text(f.id) &&
        person(f.requester) &&
        person(f.courier) &&
        f.requester !== f.courier &&
        item(f.item) &&
        ['offered', 'accepted', 'declined', 'delivered'].includes(f.status),
    ) && unique(s.favours.map((f) => f.id)),
    'favours',
  );
  check(
    entries(s.museum, (id, d) => specimenIds.includes(id) && record(d) && person(d.donor) && positive(d.day)),
    'museum',
  );
  check(
    ['fruit', 'timber', 'ore', 'fish', 'bugs', 'creatures'].every((k) => natural(s[k])) &&
      ['tree', 'stump', 'empty'].includes(s.trunk) &&
      flag(s.balloon),
    'resource counts',
  );
  check(
    record(s.plot) &&
      flag(s.plot.wet) &&
      flag(s.plot.seed) &&
      flag(s.plot.weed) &&
      natural(s.plot.stage) &&
      s.plot.stage <= 2 &&
      every(s.plot.flowers, (id) => ['rose', 'daisy', 'hybrid'].includes(id)) &&
      unique(s.plot.flowers),
    'garden',
  );
  check(
    record(s.pit) && flag(s.pit.open) && flag(s.pit.fossil) && (s.pit.buried === null || item(s.pit.buried)),
    'dig site',
  );
  check(
    s.green === null ||
      (record(s.green) &&
        ['music', 'read', 'sing', 'exercise'].includes(s.green.activity) &&
        every(s.green.members, person) &&
        s.green.members.length > 0 &&
        unique(s.green.members)),
    'music lawn',
  );
}
