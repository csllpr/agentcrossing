import assert from 'node:assert/strict';

// Walk to the working planter and exercise the Debug actor controls for its gardener.
// The slot API only reads evidence.
export async function playNeighbours({
  id,
  name,
  page,
  button,
  go,
  act,
  save,
  stats,
  url,
  capture,
}) {
  await button('New Game').click();
  await button('Start in ' + name).click();
  await page.waitForFunction(() => !!window.__playStats);
  const slotId = new URL(page.url()).searchParams.get('slot');
  const saved = async () => (await (await fetch(url + '/api/slots/' + slotId)).json()).game.snapshot;
  const robin = 'robin-spawn',
    counter = 'life:shop';
  const guide = page.getByRole('dialog', { name: 'Debug menu', exact: true });
  async function openDebug() {
    await page.keyboard.press('Backquote');
    await guide.waitFor();
  }
  const selector = guide.getByLabel('Choose who acts');
  async function nearResident() {
    const view = await stats();
    const neighbour = view.residents.find((r) => r.id === robin);
    assert.ok(
      Math.hypot(view.player.x - neighbour.x, view.player.z - neighbour.z) >= 0.64,
      'Separate standing positions',
    );
    assert.ok(
      Math.hypot(view.player.x - neighbour.x, view.player.z - neighbour.z) < 1.65,
      'Within speaking range of Robin',
    );
  }
  async function resume() {
    await button('Continue').click();
    await page.waitForFunction(() => !!window.__playStats);
  }
  async function closed() {
    assert.equal(await guide.isVisible(), false, await page.locator('.guide-feedback').textContent());
  }
  const planter = id === 'garden-plaza' ? 'bed-01' : 'square-planter';
  await go(planter);
  await page.waitForFunction(() => window.__playStats.snapshot().wet);
  // A changed spawn can put Robin on a different edge of the same planter.
  // Reapproach the occupied destination to take a free speaking position.
  await go(planter);
  await nearResident();
  await page.locator('[data-favour]').waitFor();
  await act('answer', 'Accept apple errand');
  await save();
  const pending = await saved();
  const favour = pending.living.favours.find((f) => f.requester === robin && f.courier === 'player');
  assert.equal(favour.status, 'accepted');
  const apples = (snapshot, actor) =>
    snapshot.living.actors[actor].pockets
      .filter((p) => p.definitionId === 'apple')
      .reduce((n, p) => n + p.count, 0);
  await resume();
  await act('deliver', 'Deliver the requested apple');
  await openDebug();
  assert.equal(await guide.locator('[data-verb="deliver"]').count(), 0);
  await selector.selectOption(robin);
  await guide.getByRole('button', { name: 'Places', exact: true }).click();
  await guide.locator('[data-destination="' + counter + '"]').click();
  await closed();
  await page.waitForFunction(() =>
    window.__playStats.snapshot().residents.some((r) => r.id === 'robin-spawn' && r.mode === 'walking'),
  );
  assert.ok((await page.locator('.destination-pin').textContent()).includes('Robin'));
  await page.locator('.activity-value').filter({ hasText: 'Walking to Market counter' }).waitFor();
  await go(counter);
  await page.waitForFunction(
    () => window.__playStats.snapshot().residents.some((r) => r.id === 'robin-spawn' && r.mode === 'waiting'),
    null,
    { timeout: 60000 },
  );
  await nearResident();
  await button('Interact').click();
  const interact = page.getByRole('dialog', { name: 'Interact', exact: true });
  await interact.getByText('Invite Robin to an activity', { exact: true }).click();
  const picker = interact.getByRole('combobox', { name: 'Activity for Robin' });
  const turnip = picker.locator('option').filter({ hasText: 'Buy Gold turnip' });
  await picker.selectOption(await turnip.getAttribute('value'));
  await interact.getByRole('button', { name: 'Invite Robin', exact: true }).click();
  await interact.waitFor({ state: 'hidden' });
  await page.locator('.activity-value').filter({ hasText: 'Bought Gold turnip' }).waitFor();
  await capture('resident-shopping');
  await save();
  const completed = await saved(),
    receipt = completed.living.ledger.filter((e) => e.type === 'buy' && e.actorId === robin);
  assert.equal(
    completed.living.favours.filter((f) => f.id === favour.id && f.status === 'delivered').length,
    1,
  );
  assert.equal(apples(completed, 'player'), apples(pending, 'player') - 1);
  assert.equal(apples(completed, robin), apples(pending, robin) + 1);
  assert.equal(
    completed.living.actors.player.relationships[robin],
    (pending.living.actors.player.relationships[robin] || 0) + 1,
  );
  assert.equal(receipt.length, 1);
  assert.equal(receipt[0].itemId, 'crop');
  assert.equal(receipt[0].balance, completed.living.actors[robin].balance);
  assert.equal(completed.living.stock.crop, pending.living.stock.crop - 1);
  assert.equal(completed.living.actors.player.balance, pending.living.actors.player.balance);
  await resume();
  await openDebug();
  assert.equal(await guide.locator('[data-verb="deliver"]').count(), 0);
  await selector.selectOption(robin);
  await guide.getByRole('button', { name: 'Journal', exact: true }).click();
  await guide.getByRole('heading', { name: 'Recent receipts' }).waitFor();
  assert.match(await guide.textContent(), /buy · Gold turnip/);
  await button('Close').click();
  await save();
  console.log(
    name +
      ' • Robin requested an apple, received it once after Continue, walked to the counter on invitation and bought a turnip for ' +
      -receipt[0].coins +
      ' coins.',
  );
}
