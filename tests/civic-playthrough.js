// Exercise the constructed route with actual browser movement and use each new
// facility through its public notebook controls.
import assert from 'node:assert/strict';

export async function playCivic({
  id,
  name,
  page,
  button,
  notebook,
  guide,
  go,
  act,
  save,
  stats,
  capture,
  url,
}) {
  await button('New Game').click();
  await button('Start in ' + name).click();
  await page.waitForFunction(() => !!window.__playStats);
  const slot = new URL(page.url()).searchParams.get('slot');
  const slotURL = url + '/api/slots/' + slot;
  await act('pace', 'run');
  await go('town/council');
  for (const verb of ['welcome-kit', 'permit', 'accept-goal']) await act(verb);
  await go('town/bank/-1');
  for (const verb of ['propose', 'fund', 'fund', 'build']) await act(verb);
  const west = (await stats()).player.x;
  await go('town/bank/1');
  assert.ok((await stats()).player.x > west + 2, 'Crossed to the eastern bank');
  await capture('footbridge');
  await go('town/ferry');
  await act('depart');
  await go('town/shells');
  await act('beachcomb');
  await go('town/camp');
  await act('invite-visitor');
  await go('town/return');
  await act('arrive');
  await go('town/council');
  for (const verb of ['host', 'complete-goal', 'claim-reward', 'participate']) await act(verb);
  const house = id === 'garden-plaza' ? 'house-01' : 'post-cottage';
  const guest = id === 'garden-plaza' ? 'guest-lodge' : 'mint-cottage';
  await go('town/door/' + guest);
  await act('recruit');
  await act('enter');
  assert.equal((await stats()).location, 'room:' + guest);
  await page.waitForFunction(() =>
    window.__playStats.snapshot().residents.some((r) => r.id === 'rowan-visitor'),
  );
  await go('town/' + guest + '/exit');
  await act('exit');
  await go('town/door/' + house);
  await act('enter');
  await act('upgrade');
  await act('place', 'lamp');
  await go('town/object/1');
  await act('toggle');
  await go('town/' + house + '/wardrobe');
  for (const verb of ['change-clothes', 'create-pattern', 'apply-pattern']) await act(verb);
  await go('town/' + house + '/cot');
  await act('lie-down');
  await act('get-up');
  await go('town/' + house + '/exit');
  await act('exit');
  // The actor's return pose faces clear ground away from the door.
  await act('place', 'chair');
  await go('town/object/2');
  await act('sit');
  await capture('seated');
  await save();
  const { game } = await (await fetch(slotURL)).json();
  const s = game.snapshot,
    town = s.town;
  assert.equal(town.people.player.seat.id, 'town/object/2');
  assert.equal(town.people.player.outfit, 'Ferry scarf');
  assert.equal(town.people.player.paidDay, s.day);
  assert.equal(town.works.stage, 'open');
  assert.equal(town.homes[house].finish, 'Sea glass');
  assert.equal(town.homes[house].expanded, true);
  assert.ok(town.objects.find((f) => f.kind === 'lamp' && f.lit));
  assert.equal(town.guest.home, guest);
  assert.ok(s.residents.some((r) => r.id === 'rowan-visitor' && r.location === 'room:' + guest));
  await button('Continue').click();
  await page.waitForFunction(() => !!window.__playStats);
  await act('stand');
  await go('town/bank/-1');
  await go('town/bank/1');
  assert.ok((await stats()).player.x > west + 2);
  await save();
  console.log(
    name +
      ' furnished, recruited Rowan, crossed the new footbridge and restored the occupied chair, lamp, room, outfit and survey pay.',
  );
}
