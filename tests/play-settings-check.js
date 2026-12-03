import assert from 'node:assert/strict';

// Read only the underlying WebGL frame. DOM controls and their changing labels
// are excluded, and the simulation clock is paused throughout these comparisons.
async function frameSignature(page) {
  return page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const probe = document.createElement('canvas');
            probe.width = 128;
            probe.height = 80;
            const ctx = probe.getContext('2d');
            ctx.drawImage(document.querySelector('.world-canvas'), 0, 0, probe.width, probe.height);
            const pixels = ctx.getImageData(0, 0, probe.width, probe.height).data;
            let hash = 5381;
            for (let i = 0; i < pixels.length; i++) hash = (Math.imul(hash, 33) ^ pixels[i]) >>> 0;
            resolve(hash);
          }),
        ),
      ),
  );
}

export async function checkPlaySettings(page) {
  await page.goto(new URL('/play?map=alder-bay', page.url()).href);
  const stats = () => page.evaluate(() => window.__playStats.snapshot());
  const open = () => page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  const curve = dialog.getByRole('slider', { name: 'World curve' });
  const volume = dialog.getByRole('slider', { name: 'Master volume' });
  await open();
  const before = await stats();
  await curve.press('Home');
  assert.equal((await stats()).settings.curve, 0);
  const flat = await frameSignature(page);
  await curve.press('End');
  const curved = await frameSignature(page);
  assert.notEqual(curved, flat, 'World curve changes rendered geometry');
  await dialog.getByText('Shadows', { exact: true }).click();
  assert.equal((await stats()).shadows, false);
  assert.notEqual(await frameSignature(page), curved, 'Shadows change the rendered frame');
  await dialog.getByRole('combobox', { name: 'Render scale' }).selectOption('0.5');
  const scaled = await stats();
  assert.equal(scaled.width, Math.floor(before.width * 0.5));
  assert.equal(scaled.height, Math.floor(before.height * 0.5));
  await volume.press('Home');
  await dialog.getByRole('button', { name: 'Test sound' }).click();
  await dialog.getByRole('radio', { name: 'First person' }).check();
  assert.equal((await stats()).time, before.time, 'Adjustments should pause the simulation');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await page.waitForFunction(() => window.__playStats?.snapshot().time > 0.15);
  const start = await stats();
  assert.deepEqual(start.settings, {
    view: 'first-person',
    curve: 2,
    shadows: false,
    renderScale: 0.5,
    volume: 0,
  });
  assert.equal(start.camera.type, 'PerspectiveCamera');
  assert.equal(start.camera.playerVisible, false);
  assert.equal(start.camera.x, start.player.x);
  assert.equal(start.camera.z, start.player.z);
  assert.ok(Math.abs(start.camera.y - start.player.y - 1.394) < 1e-6);
  await page.keyboard.down('w');
  await page.waitForFunction((x) => window.__playStats.snapshot().player.x > x + 0.5, start.player.x);
  await page.keyboard.up('w');
  const walked = await stats();
  assert.ok(Math.abs(walked.player.z - start.player.z) < 1e-6, 'East-facing W follows the street');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => window.__playStats.snapshot().camera.forward[0] < 0.7);
  await page.keyboard.up('ArrowLeft');
  const turned = await stats();
  assert.equal(turned.player.x, walked.player.x, 'Looking left must not walk');
  const plaza = new URL('/play?map=garden-plaza&focus=tree-01', page.url());
  await page.goto(plaza.href);
  await page.waitForFunction(() => window.__playStats?.snapshot().time > 0.15);
  assert.equal(
    (await stats()).camera.type,
    'OrthographicCamera',
    'Backstage can still inspect a distant placement',
  );
  await page.keyboard.press('w');
  assert.equal((await stats()).camera.type, 'PerspectiveCamera', 'Movement returns to preferred lens');
  await page.keyboard.press('Escape');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Restore defaults' }).click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  const restored = await stats();
  assert.deepEqual(restored.settings, before.settings);
  assert.equal(restored.camera.type, 'OrthographicCamera');
  assert.equal(restored.camera.playerVisible, true);
  assert.equal(restored.pixelRatio, 1);
  assert.equal(restored.shadows, true);
  console.log(
    '8. Settings paused Play, changed the framebuffer, persisted all five controls and restored town view after eye-level movement.',
  );
}
