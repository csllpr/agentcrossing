import assert from 'node:assert/strict';

// Use real keyboard input around the planter lip and the same actor selector
// that a player uses to invite a neighbour. The slot API only reads evidence.
export async function playNeighbours({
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
  async function hold(key, axis, end) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ({ axis, end }) => window.__playStats.snapshot().player[axis] >= end,
        { axis, end },
        { timeout: 3500 },
      );
    } finally {
      await page.keyboard.up(key);
    }
  }
  async function resume() {
    await button('Continue').click();
    await page.waitForFunction(() => !!window.__playStats);
  }
  async function closed() {
    assert.equal(await guide.isVisible(), false, await page.locator('.guide-feedback').textContent());
  }
  await go(id === 'garden-plaza' ? 'bed-01' : 'square-planter');
  await page.waitForFunction(() => window.__playStats.snapshot().wet);
  if (id === 'garden-plaza') {
    await hold('s', 'z', 1.03);
    await hold('d', 'x', 3.85);
  }
  await nearResident();
  await page.waitForFunction(() => !!document.querySelector('.notebook-button').dataset.favour);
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
  await notebook();
  assert.equal(await guide.locator('[data-verb="deliver"]').count(), 0);
  await selector.selectOption(robin);
  await button('Places').click();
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
  await notebook();
  await selector.selectOption(robin);
  await guide.locator('[data-verb="buy"]').filter({ hasText: 'Buy Gold turnip' }).click();
  await closed();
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
  await notebook();
  assert.equal(await guide.locator('[data-verb="deliver"]').count(), 0);
  await selector.selectOption(robin);
  await button('Journal').click();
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
