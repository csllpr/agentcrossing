import { good, refusal, countOf, receive } from './pockets.js';
import { withTool } from './living-economy.js';
import { specimenIds } from '../content/living.js';
import { distance } from './spatial.js';
import { surfaceAt } from '../content/terrain.js';

function note(a, id) {
  if (!a.journal.includes(id)) a.journal.push(id);
}
function random(s) {
  s.random = (Math.imul(s.random, 1664525) + 1013904223) >>> 0;
  return s.random / 4294967296;
}
export function fieldActions(ctx, actor, t, add) {
  const { state: s, account, trade, world, fmt } = ctx;
  const a = account(actor);
  const now = world.time;
  const catchItem = (id, quantity) => {
    if (s[quantity] <= 0) return refusal('Another collector got here first. Come back tomorrow.');
    const r = trade(actor, { give: { [id]: 1 } });
    if (!r.ok) return r;
    s[quantity]--;
    note(a, id);
    return good('Caught ' + fmt(id) + '! Recorded in your field journal.');
  };
  if (t.kind === 'stream') {
    if (!t.water || surfaceAt(world.map, t.water.x, t.water.z).kind !== 'river') {
      add('observe', 'Inspect the dry riverbank', () => good('There is no open water at this bank.'));
      return;
    }
    if (!a.swimming) {
      if (!a.cast) {
        add('bait', 'Scatter crumb bait', () => {
          const r = trade(actor, { take: { bait: 1 } });
          if (!r.ok) return r;
          s.fish++;
          return good('A new shadow appeared in the water.');
        });
        add('cast', 'Cast a line', () => {
          const tool = ctx.equipped(actor);
          if (!tool || !tool.durability) return refusal('Equip a sound brook rod first.');
          if (!s.fish) return refusal('No shadows left. Scatter some bait.');
          const bite = now + 1 + random(s) * 2;
          a.cast = { bite, expires: bite + 5, hooked: false, toolId: tool.id };
          return good('Watch the float. Hook when it dips.');
        });
      } else if (!a.cast.hooked) {
        add('hook', now >= a.cast.bite ? 'The float dipped! Hook now' : 'Watch float · hook fish', () => {
          if (now < a.cast.bite || now > a.cast.expires) {
            a.cast = null;
            return refusal('The fish escaped. Wait for the float to dip.');
          }
          a.cast.hooked = true;
          a.cast.expires = now + 6;
          return good('On the line! Reel it in.');
        });
      } else
        add('reel', 'Reel in the minnow', () => {
          if (ctx.equipped(actor)?.id !== a.cast.toolId) {
            a.cast = null;
            return refusal('The rod was put away.');
          }
          a.cast = null;
          return withTool(ctx, actor, 'rod', () => catchItem('fish', 'fish'));
        });
      add('swim', 'Enter the water', () => {
        if (!ctx.equipped(actor)) return refusal('Equip the river suit before swimming.');
        if (!t.water) return refusal('There is no safe water entry at this bank.');
        a.swimming = true;
        a.diving = false;
        a.shore = { x: actor.x, z: actor.z, y: actor.y };
        Object.assign(actor, t.water, { y: surfaceAt(world.map, t.water.x, t.water.z).height - 0.5 });
        return good('Entered the river. Dive where bubbles rise.');
      });
    } else if (!a.diving)
      add('dive', 'Dive for bubbles', () => {
        a.diving = true;
        a.diveAt = now;
        actor.y -= 1.85;
        return good('Underwater. Reach for the whelk after one second.');
      });
    else
      add('catch', 'Collect the pearl whelk', () => {
        if (now - a.diveAt < 1) return refusal('Follow the bubbles a moment longer.');
        if (a.caughtDive) return refusal('Surface for another breath first.');
        const result = catchItem('creature', 'creatures');
        if (result.ok) a.caughtDive = true;
        return result;
      });
  }
  if (t.kind === 'meadow') {
    if (!a.swing)
      add('swing', 'Swing butterfly net', () => {
        const tool = ctx.equipped(actor);
        if (!tool || !tool.durability) return refusal('Equip a butterfly net.');
        if (!s.bugs) return refusal('The moths have scattered until tomorrow.');
        a.swing = { expires: now + 4 };
        return good('A mintwing is in reach. Close the net!');
      });
    else
      add('catch', 'Close the net', () => {
        a.swing = null;
        return withTool(ctx, actor, 'net', () => catchItem('bug', 'bugs'));
      });
  }
  if (t.kind === 'balloon') {
    if (s.balloon) {
      if (!a.aim)
        add('aim', 'Aim at the ribbon balloon', () => {
          a.aim = true;
          return good('Aim set. Shoot with a sling.');
        });
      else
        add('shoot', 'Shoot balloon', () =>
          withTool(ctx, actor, 'sling', () => {
            const result = trade(actor, { give: { present: 1 } });
            if (!result.ok) return result;
            s.balloon = false;
            a.aim = false;
            return good('Recovered a ribbon parcel.');
          }),
        );
    }
  }
  if (t.kind === 'museum') {
    if (countOf(a.pockets, 'unassessed'))
      add('identify', 'Assess the stone nodule', () => {
        const r = trade(actor, { take: { unassessed: 1 }, give: { fossil: 1 } });
        if (r.ok) note(a, 'fossil');
        return r.ok ? good('A spiral ammonite!') : r;
      });
    for (const id of specimenIds.filter((id) => countOf(a.pockets, id))) {
      add(
        'register',
        'Record ' + fmt(id),
        () => {
          note(a, id);
          return good('Recorded ' + fmt(id) + '.');
        },
        { itemId: id },
      );
      add(
        'donate',
        'Donate ' + fmt(id),
        () => {
          if (s.museum[id]) return refusal('Already on display. You keep this specimen.');
          const r = trade(actor, { take: { [id]: 1 } });
          if (!r.ok) return r;
          s.museum[id] = { donor: actor.id, day: s.day };
          note(a, id);
          return good('Added ' + fmt(id) + ' to the museum.');
        },
        { itemId: id },
      );
    }
    add('display', 'Inspect collection case', () =>
      good(
        Object.keys(s.museum).length
          ? 'On display: ' + Object.keys(s.museum).map(fmt).join(', ') + '.'
          : 'The case is waiting for its first specimen.',
      ),
    );
  }
  if (t.kind === 'green') {
    const band = s.green;
    if (!band)
      for (const [type, label] of [
        ['read', 'Read the nature almanac'],
        ['music', 'Play the hand bells'],
        ['sing', 'Sing a round'],
        ['exercise', 'Start morning stretches'],
      ])
        add(type, label, () => {
          s.green = { activity: type, members: [actor.id] };
          return good('Started ' + label.toLowerCase() + '.');
        });
    else if (!band.members.includes(actor.id)) {
      add('observe', 'Watch ' + band.activity, () =>
        good('The group is enjoying ' + band.activity + '. Join in nearby.'),
      );
      add('join', 'Join ' + band.activity, () => {
        band.members.push(actor.id);
        return good('Joined the group.');
      });
    } else
      add('leave', 'Leave the group', () => {
        band.members = band.members.filter((id) => id !== actor.id);
        if (!band.members.length) s.green = null;
        return good('Left the group.');
      });
  }
  if (t.kind === 'mailbox') {
    add('notice', 'Read the village notice', () =>
      good('Field club: bring a minnow, moth, whelk, fossil or print to the museum.'),
    );
    for (const other of [world.player, ...world.residents].filter((o) => o !== actor))
      add(
        'send',
        'Send a field-club postcard to ' + other.id,
        () => {
          ctx.account(other).mail.push({
            id: ctx.nextId(),
            from: actor.id,
            body: 'Meet me on the music lawn after the market!',
            read: false,
          });
          return good('Postcard sent to ' + other.id + '.');
        },
        { instanceId: other.id },
      );
    for (const letter of a.mail)
      add(
        'read',
        'Read postcard from ' + letter.from,
        () => {
          letter.read = true;
          return good(letter.body);
        },
        { instanceId: letter.id },
      );
  }
}
export function personalField(ctx, actor, add) {
  const a = ctx.account(actor);
  if (countOf(a.pockets, 'present'))
    add('unwrap', 'Unwrap ribbon parcel', () => {
      const r = ctx.trade(actor, { take: { present: 1 }, give: { art: 1 } });
      if (!r.ok) return r;
      note(a, 'art');
      return good('Unwrapped a little estuary print.');
    });
  if (a.swimming)
    add('surface', 'Surface and return to the bank', () => {
      Object.assign(actor, a.shore);
      a.swimming = false;
      a.diving = false;
      a.caughtDive = false;
      return good('Back on the bank.');
    });
}
export function socialActions(ctx, actor, other, add) {
  const a = ctx.account(actor),
    b = ctx.account(other),
    s = ctx.state;
  const bond = () => {
    a.relationships[other.id] = (a.relationships[other.id] || 0) + 1;
    b.relationships[actor.id] = (b.relationships[actor.id] || 0) + 1;
  };
  add('emote', 'Wave to ' + other.id, () => {
    a.emote = { until: ctx.world.time + 2, type: 'wave' };
    return good('You exchanged a wave.');
  });
  if (
    !s.favours.some(
      (f) => f.requester === actor.id && f.courier === other.id && ['offered', 'accepted'].includes(f.status),
    )
  )
    add('request', 'Ask ' + other.id + ' to bring an apple', () => {
      s.favours.push({
        id: ctx.nextId(),
        requester: actor.id,
        courier: other.id,
        item: 'apple',
        status: 'offered',
      });
      return good('“Could you bring me a honey apple?”');
    });
  const f = s.favours.find(
    (f) => f.requester === other.id && f.courier === actor.id && ['offered', 'accepted'].includes(f.status),
  );
  if (f?.status === 'offered') {
    add('answer', 'Accept apple errand', () => {
      f.status = 'accepted';
      return good('Bring a honey apple to ' + other.id + '.');
    });
    add('decline', 'Decline apple errand', () => {
      f.status = 'declined';
      return good('“Another time, then.”');
    });
  }
  if (f?.status === 'accepted')
    add('deliver', 'Deliver the requested apple', () => {
      const result = transferOne(ctx, actor, other, f.item);
      if (!result.ok) return result;
      f.status = 'delivered';
      bond();
      return good('“Just what I needed!” Friendship grew.');
    });
  for (const id of new Set(
    a.pockets.filter((p) => !s.items[p.definitionId].durability).map((p) => p.definitionId),
  )) {
    add(
      id === 'lost-pouch' ? 'return' : 'give',
      (id === 'lost-pouch' ? 'Return ' : 'Give ') + ctx.fmt(id) + ' to ' + other.id,
      () => {
        if (id === 'lost-pouch' && other.id !== s.pouchOwner)
          return refusal('The initials belong to ' + s.pouchOwner + '.');
        const result = transferOne(ctx, actor, other, id);
        if (!result.ok) return result;
        bond();
        return good('“Thank you!” Friendship grew.');
      },
      { itemId: id },
    );
  }
}
function transferOne(ctx, actor, other, id) {
  const b = ctx.account(other),
    a = ctx.account(actor),
    stack = a.pockets.find((p) => p.definitionId === id);
  if (!stack) return refusal('Bring ' + ctx.fmt(id) + ' first.');
  const single = stack.count === 1;
  const result = receive(b, single ? stack : { ...stack, id: ctx.nextId(), count: 1 });
  if (!result.ok) return result;
  if (single) {
    a.pockets.splice(a.pockets.indexOf(stack), 1);
    if (a.held === stack.id) a.held = null;
  } else stack.count--;
  return good('Delivered.');
}
export function advanceField(ctx) {
  const { state: s, world } = ctx;
  for (const actor of [world.player, ...world.residents]) {
    const a = ctx.account(actor);
    if (!a) continue;
    if (
      a.cast &&
      (world.time > a.cast.expires ||
        actor.mode === 'talking' ||
        (world.conversationResident && actor === world.player) ||
        distance(actor, ctx.site('stream')) > 2.5 ||
        ctx.equipped(actor)?.id !== a.cast.toolId)
    )
      a.cast = null;
    if (a.swing && (world.time > a.swing.expires || distance(actor, ctx.site('meadow')) > 2.2))
      a.swing = null;
    if (a.emote && world.time > a.emote.until) a.emote = null;
    if (a.gesture && world.time > a.gesture.until) a.gesture = null;
  }
  if (s.green) {
    s.green.members = s.green.members.filter((id) => {
      const actor = world.actor(id);
      return actor && actor.mode !== 'talking' && distance(actor, ctx.site('green')) <= 2;
    });
    if (!s.green.members.length) s.green = null;
  }
}
