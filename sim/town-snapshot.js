import { crossingDeck, furniture, overlap } from '../content/town-kit.js';

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const entries = (obj, predicate) => record(obj) && Object.entries(obj).every(([k, v]) => predicate(k, v));
const natural = (n) => Number.isSafeInteger(n) && n >= 0;
const flag = (v) => typeof v === 'boolean';
const pattern = (v) => ['Honeycomb', 'Sea glass'].includes(v);
const unique = (list) => list.length === new Set(list).size;
const check = (condition, detail) => {
  if (!condition) throw Error('Invalid town snapshot (' + detail + ')');
};

export function validateTownSnapshot(s, world, base, cottages, savedTerrain) {
  check(s?.version === 1 && natural(s.next) && s.next >= 1, 'version or sequence');
  const actors = new Set([world.player, ...world.residents].map((a) => a.id));
  const houses = new Set(cottages.map((f) => f.id));
  check(
    entries(
      s.homes,
      (id, h) =>
        houses.has(id) &&
        record(h) &&
        (h.owner === null || actors.has(h.owner)) &&
        flag(h.expanded) &&
        pattern(h.finish),
    ),
    'home ownership',
  );
  check(
    entries(s.entrances, (door, home) => houses.has(door) && houses.has(home)) &&
      unique([...houses].map((id) => s.entrances[id] || id)),
    'paired doors',
  );
  check(
    entries(
      s.returns,
      (id, r) => actors.has(id) && record(r) && [...houses].some((h) => r.door === 'town/door/' + h),
    ),
    'return door',
  );
  check(
    entries(s.roles, (id, role) => actors.has(id) && role === 'builder'),
    'builder permits',
  );
  const w = s.works;
  check(
    record(w) &&
      ['survey', 'funding', 'ready', 'open'].includes(w.stage) &&
      natural(w.funds) &&
      w.funds <= 10 &&
      entries(w.contributions, (id, n) => actors.has(id) && natural(n) && n > 0) &&
      Object.values(w.contributions).reduce((a, b) => a + b, 0) === w.funds &&
      (w.stage !== 'survey' || w.funds === 0) &&
      ['ready', 'open'].includes(w.stage) === (w.funds === 10) &&
      (w.stage === 'open' ? s.roles[w.builder] === 'builder' : w.builder === null),
    'footbridge funding',
  );
  const g = s.guest;
  const guestId = g?.residentId ?? 'rowan-visitor';
  check(
    record(g) &&
      ['camping', 'invited', 'hosted', 'settled'].includes(g.status) &&
      (g.status === 'settled'
        ? houses.has(g.home) && s.homes[g.home]?.owner === guestId && world.actor(guestId)?.settled
        : g.home === null && !world.actor(guestId)?.settled),
    'visitor household',
  );
  const local = (key) =>
    key === 'outdoors' ||
    key === 'shell-cay' ||
    (typeof key === 'string' && key.startsWith('room:') && houses.has(key.slice(5)));
  for (const actor of [world.player, ...world.residents]) check(local(actor.location), 'actor location');
  for (const drop of world.living.state.ground) check(local(drop.location), 'ground item location');
  for (const chest of Object.keys(world.living.state.chests))
    check(
      [...houses].some((id) => chest === 'town/' + id + '/chest'),
      'storage location',
    );
  check(
    entries(
      s.people,
      (id, p) =>
        actors.has(id) &&
        record(p) &&
        ['walk', 'run', 'sneak'].includes(p.gait) &&
        ['Everyday', 'Ferry scarf'].includes(p.outfit) &&
        pattern(p.pattern) &&
        flag(p.starter) &&
        natural(p.shells) &&
        ['shellDay', 'goalDay', 'paidDay', 'eventDay'].every((k) => natural(p[k]) && p[k] <= world.day) &&
        flag(p.goalProgress) &&
        p.paidDay <= p.goalDay &&
        (!p.goalProgress || p.goalDay > 0) &&
        (p.paidDay === 0 || p.paidDay !== p.goalDay || p.goalProgress) &&
        (!p.traversal ||
          (['climb', 'vault'].includes(p.traversal.type) &&
            Number.isFinite(p.traversal.started) &&
            p.traversal.started >= 0 &&
            p.traversal.started <= world.time &&
            (!p.traversal.from ||
              [p.traversal.from.x, p.traversal.from.y, p.traversal.from.z].every(Number.isFinite)))),
    ),
    'personal progress',
  );
  check(Array.isArray(s.objects) && Array.isArray(s.changes), 'object lists');
  const originalIds = new Set((base.terrain?.features || []).map((f) => f.id));
  const serials = [];
  for (const obj of s.objects) {
    check(
      record(obj) &&
        typeof obj.id === 'string' &&
        [obj.x, obj.z, obj.rotation].every(Number.isFinite) &&
        Array.isArray(obj.footprint) &&
        obj.footprint.length === 2 &&
        obj.footprint[0] === obj.width &&
        obj.footprint[1] === obj.depth &&
        actors.has(obj.owner) &&
        typeof obj.name === 'string' &&
        local(obj.location) &&
        obj.location !== 'shell-cay',
      'furnishing',
    );
    const tile = obj.kind === 'tile';
    const matches = obj.id.match(tile ? /^town\/tile\/([1-9]\d*)$/ : /^town\/object\/([1-9]\d*)$/);
    check(matches && Number(matches[1]) < s.next, 'placement sequence');
    serials.push(matches[1]);
    if (tile) {
      const terrain = s.changes.find((f) => f?.id === obj.featureId);
      check(
        obj.featureId === 'works-tile-' + matches[1] &&
          obj.location === 'outdoors' &&
          obj.permeable === true &&
          obj.width === 1.15 &&
          obj.depth === 1.15 &&
          obj.rotation === 0 &&
          terrain?.kind === obj.terrainKind &&
          ['road', 'river', 'height'].includes(terrain.kind) &&
          terrain.x === obj.x &&
          terrain.z === obj.z,
        'earthwork link',
      );
    } else {
      const def = Object.hasOwn(furniture, obj.kind) && furniture[obj.kind];
      check(
        def &&
          def.width === obj.width &&
          def.depth === obj.depth &&
          obj.rotation % 90 === 0 &&
          flag(obj.lit) &&
          !obj.permeable &&
          !obj.existing &&
          !obj.assetId &&
          (obj.kind !== 'fence' || obj.location === 'outdoors'),
        'furnishing definition',
      );
      if (obj.location.startsWith('room:'))
        check(s.homes[obj.location.slice(5)]?.owner === obj.owner, 'furnishing owner');
    }
  }
  check(unique(serials), 'duplicate placement');
  for (const [index, o] of s.objects.entries()) {
    const dims =
      o.location === 'outdoors' ? base : { width: s.homes[o.location.slice(5)]?.expanded ? 12 : 8, depth: 8 };
    const across = o.rotation % 180 === 0;
    check(
      Math.abs(o.x) + (across ? o.width : o.depth) / 2 <= dims.width / 2 &&
        Math.abs(o.z) + (across ? o.depth : o.width) / 2 <= dims.depth / 2 &&
        !s.objects.slice(index + 1).some((other) => other.location === o.location && overlap(o, other)),
      'furnishing clearance',
    );
  }
  for (const f of s.changes) {
    check(
      record(f) &&
        !originalIds.has(f.id) &&
        [f.x, f.z, f.width, f.depth].every(Number.isFinite) &&
        f.width > 0 &&
        f.depth > 0 &&
        Math.abs(f.x) + f.width / 2 <= base.width / 2 &&
        Math.abs(f.z) + f.depth / 2 <= base.depth / 2,
      'construction bounds',
    );
    if (f.id === 'works-crossing') {
      const deck = crossingDeck(base);
      check(
        w.stage === 'open' && !!deck && ['kind', 'x', 'z', 'width', 'depth'].every((k) => f[k] === deck[k]),
        'surveyed bridge',
      );
    } else
      check(
        f.width === 1.15 &&
          f.depth === 1.15 &&
          s.objects.some((t) => t.featureId === f.id) &&
          (f.kind !== 'height' || f.rise === 0.85) &&
          (f.kind !== 'road' || f.surface === 'stone'),
        'terrain change',
      );
  }
  check(
    unique(s.changes.map((f) => f.id)) &&
      (w.stage === 'open') === s.changes.some((f) => f.id === 'works-crossing'),
    'construction records',
  );
  if (savedTerrain != null) {
    const expected = [...(base.terrain?.features || []), ...s.changes];
    check(
      savedTerrain.baseHeight === base.terrain?.baseHeight &&
        savedTerrain.seaLevel === base.terrain?.seaLevel &&
        savedTerrain.features.length === expected.length &&
        expected.every((f, index) => {
          const actual = savedTerrain.features[index];
          return (
            record(actual) &&
            Object.keys(f).length === Object.keys(actual).length &&
            Object.entries(f).every(([k, v]) => actual[k] === v)
          );
        }),
      'terrain and civic records disagree',
    );
  }
}

export function validateTownOccupancy(world, nav, fixtures, inReach, people, enabled) {
  const seats = new Set();
  for (const actor of [world.player, ...world.residents]) {
    const held = people[actor.id]?.seat;
    if (held != null) {
      const seat = fixtures(actor.location).find((f) => f.id === held.id);
      check(
        seat &&
          !seats.has(held.id) &&
          seat.kind === held.kind &&
          ['chair', 'blue-chair', 'cot'].includes(seat.kind) &&
          inReach(actor, seat) &&
          !['walking', 'watering'].includes(actor.mode),
        'seat reservation',
      );
      seats.add(held.id);
    }
    if (enabled && !world.living.account(actor).swimming) {
      const n = nav(actor);
      check(n.clear(actor, actor) && Math.abs(n.heightAt(actor) - actor.y) < 0.001, 'actor ground clearance');
    }
  }
  if (world.conversationResident)
    check(world.conversationResident.location === world.player.location, 'conversation location');
}
