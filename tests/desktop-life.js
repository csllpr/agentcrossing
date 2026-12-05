import { playerControls } from './player-controls.js';
import { visualTour } from './visual-tour.js';
// Use game controls in a foreground Chrome window on disposable slots.
import assert from 'node:assert/strict';
import { playNeighbours } from './neighbour-playthrough.js';
import { playCivic } from './civic-playthrough.js';
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'crossing-life-'));
const file = join(temp, 'project.json');
await copyFile(join(root, 'content/data/project.json'), file);
const host = spawn(process.execPath, ['app/host.js'], {
  cwd: root,
  env: { ...process.env, PORT: 0, AGENT_CROSSING_PROJECT: file, AGENT_CROSSING_SLOTS: join(temp, 'slots') },
  stdio: ['ignore', 'pipe', 'inherit'],
});
let browser;
try {
  const message = (await Promise.race([once(host.stdout, 'data'), once(host, 'exit')]))[0];
  const url = String(message).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
  browser = await chromium.launch({ channel: 'chrome', headless: process.env.HEADLESS === '1' });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const { openPanel, go, act } = playerControls(page);
  const stats = () => page.evaluate(() => window.__playStats.snapshot());
  let mapId;
  const capture = async (name) => {
    if (!process.env.CROSSING_CAPTURES) return;
    await mkdir(process.env.CROSSING_CAPTURES, { recursive: true });
    await page.screenshot({
      path: join(process.env.CROSSING_CAPTURES, mapId + '-' + name + '.jpg'),
      quality: 84,
    });
  };
  async function camera(name) {
    await button('Settings').click();
    await page.getByRole('radio', { name, exact: true }).check();
    await button('Done').click();
  }
  async function save() {
    const saved = page.waitForResponse(
      (r) => r.url().includes('/api/slots/') && r.request().method() === 'PUT',
    );
    await button('Save & Quit').click();
    assert.equal((await saved).status(), 200);
    await button('Continue').waitFor();
  }
  await page.goto(url);
  for (const [id, name] of [
    ['garden-plaza', 'Garden Plaza'],
    ['alder-bay', 'Alder Bay'],
  ]) {
    mapId = id;
    if (process.env.VISUAL_TOUR === '1') {
      await visualTour({ id, name, page, button, go, act, camera, capture });
      continue;
    }
    if (process.env.ONLY_NEIGHBOURS === '1') {
      await playNeighbours({ id, name, page, button, go, act, save, stats, capture, url });
      continue;
    }
    if (process.env.ONLY_CIVIC === '1') {
      await playCivic({ id, name, page, button, go, act, save, stats, capture, url });
      continue;
    }
    await button('New Game').click();
    await button('Start in ' + name).click();
    await page.waitForFunction(() => !!window.__playStats);
    const slotId = new URL(page.url()).searchParams.get('slot');
    const pockets = await openPanel('Pockets');
    await pockets.getByRole('button', { name: 'Open wardrobe' }).click();
    const wardrobe = page.getByRole('dialog', { name: 'Wardrobe', exact: true });
    await wardrobe.locator('.style-preview canvas').waitFor();
    await wardrobe.getByRole('radio', { name: 'Beanie', exact: true }).check();
    await wardrobe.getByRole('button', { name: 'Apply changes' }).click();
    await openPanel('Pockets');
    const can = pockets.locator('[data-pocket-instance]').filter({ hasText: 'Watering can' }).first();
    await can.click();
    await pockets.getByRole('button', { name: 'Dye Watering can', exact: true }).click();
    const dye = page.getByRole('dialog', { name: 'Dye Watering can', exact: true });
    await dye.getByRole('radio', { name: 'Plum', exact: true }).check();
    await dye.getByRole('button', { name: 'Apply changes' }).click();
    await act('pace', 'run');
    await go('life:orchard');
    await act('equip', 'axe');
    for (let i = 0; i < 2; i++) {
      await act('chop');
      await act('pickup', 'wood');
    }
    await go('life:workshop');
    await act('learn', 'chair');
    await act('craft', 'chair');
    await go('life:shop');
    await act('sell', 'chair');
    await act('buy', 'Buy Gold turnip');
    await act('order', 'Order Crumb bait');
    await save();
    await button('Continue').click();
    await page.waitForFunction(() => !!window.__playStats);
    const paid = (await (await fetch(url + '/api/slots/' + slotId)).json()).game.snapshot;
    assert.equal(paid.player.appearance.headwear, 'beanie');
    await openPanel('Pockets');
    assert.match(await can.innerText(), /Plum/);
    await page.keyboard.press('Escape');
    const due = paid.living.orders.find((o) => o.owner === 'player' && o.itemId === 'bait').due;
    await page.waitForFunction((d) => window.__playStats.snapshot().time >= d, due);
    await capture('market-pickup');
    await act('collect', 'Crumb bait');
    const journal = await openPanel('Journal');
    await journal.getByRole('heading', { name: 'Recent receipts' }).waitFor();
    assert.match(await journal.innerText(), /Collected Crumb bait/i);
    await page.keyboard.press('Escape');
    await go('life:kitchen');
    await act('learn', 'potage');
    await act('cook', 'potage');
    await capture('kitchen');
    console.log(name + ' gathered wood, crafted and sold a chair, bought a crop and cooked it.');
    await go('life:dig');
    await act('equip', 'Spade');
    await act('excavate');
    await go('life:museum');
    await act('identify');
    await act('donate', 'ammonite');
    await go('town/council');
    await act('welcome-kit');
    await camera('First person');
    await capture('council-eye');
    await go('town/ferry');
    await act('depart');
    assert.equal((await stats()).location, 'shell-cay');
    await go('town/shells');
    await act('beachcomb');
    await camera('Town view');
    await capture('cay');
    await go('town/return');
    await act('arrive');
    const doors = (await (await fetch(url + '/api/slots/' + slotId)).json()).game.project.maps
      .find((m) => m.id === id)
      .placements.filter((p) => ['house', 'sage-cottage', 'blue-cottage'].includes(p.assetId));
    const house = doors[0].id;
    await go('town/door/' + house);
    await act('enter');
    assert.equal((await stats()).location, 'room:' + house);
    await go('town/' + house + '/wardrobe');
    await act('change-clothes');
    await act('create-pattern');
    await act('apply-pattern');
    await capture('room');
    await save();
    const saved = (await (await fetch(url + '/api/slots/' + slotId)).json()).game.snapshot;
    assert.equal(saved.living.museum.fossil.donor, 'player');
    assert.ok(saved.living.actors.player.pockets.some((s) => s.definitionId === 'dish'));
    assert.ok(saved.living.actors.player.pockets.some((s) => s.definitionId === 'shell'));
    await button('Continue').click();
    await page.waitForFunction(() => !!window.__playStats);
    assert.equal((await stats()).location, 'room:' + house);
    await go('town/' + house + '/exit');
    await act('exit');
    assert.equal((await stats()).location, 'outdoors');
    await save();
    console.log(
      name + ' recovered its donated fossil, cooked meal, shell, clothing and cottage after Continue.',
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  if (host.exitCode === null && host.signalCode === null) {
    const stopped = once(host, 'exit');
    host.kill();
    await stopped;
  }
  await rm(temp, { recursive: true, force: true });
}
