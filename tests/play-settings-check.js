import assert from 'node:assert/strict';

// Read only the underlying WebGL frame. DOM controls and their changing labels
// are excluded, and the simulation clock is paused throughout these comparisons.
async function measureFrame(page) {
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
            const ground = [0, 0, 0],
              skyline = [0, 0, 0];
            const halfway = pixels.length / 2;
            for (let i = 0; i < pixels.length; i += 4) {
              for (let channel = 0; channel < 3; channel++) {
                const value = pixels[i + channel];
                hash = (Math.imul(hash, 33) ^ value) >>> 0;
                if (i >= halfway) ground[channel] += value;
                if (i < halfway / 2) skyline[channel] += value;
              }
            }
            resolve({
              hash,
              ground: ground.map((total) => total / (halfway / 4)),
              skyline: skyline.map((total) => total / (halfway / 8)),
            });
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
  const planarReflections = dialog.getByRole('checkbox', { name: 'Planar reflections' });
  assert.equal(await planarReflections.isChecked(), false);
  await curve.press('Home');
  assert.equal((await stats()).settings.curve, 0);
  const flat = (await measureFrame(page)).hash;
  await curve.press('End');
  const curved = (await measureFrame(page)).hash;
  assert.notEqual(curved, flat, 'World curve changes rendered geometry');
  await dialog.getByText('Shadows', { exact: true }).click();
  assert.equal((await stats()).shadows, false);
  assert.notEqual((await measureFrame(page)).hash, curved, 'Shadows change the rendered frame');
  await planarReflections.check();
  assert.equal((await stats()).settings.planarReflections, true);
  const shadows = dialog.getByRole('checkbox', { name: 'Shadows', exact: true });
  const lighting = ['Cottage bounce lighting', 'Contact-hardening shadows', 'Ambient occlusion', 'Volumetric lighting']
    .map((name) => dialog.getByRole('checkbox', { name, exact: true }));
  await shadows.check();
  for (const option of lighting) {
    assert.equal(await option.isChecked(), false);
    await option.check();
  }
  await shadows.uncheck();
  assert.equal(await lighting[1].isDisabled(), true);
  assert.equal(await lighting[3].isDisabled(), true);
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
    planarReflections: true,
    cottageBounce: true,
    softShadows: true,
    ambientOcclusion: true,
    volumetricLighting: true,
    renderScale: 0.5,
    volume: 0,
    timeOfDay: 720,
    timeScale: 60,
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
  assert.equal(await planarReflections.isChecked(), true);
  await dialog.getByRole('button', { name: 'Restore defaults' }).click();
  assert.equal(await planarReflections.isChecked(), false);
  for (const option of lighting) assert.equal(await option.isChecked(), false);
  await dialog.getByRole('button', { name: 'Done' }).click();
  const restored = await stats();
  assert.deepEqual(restored.settings, before.settings);
  assert.equal(restored.camera.type, 'OrthographicCamera');
  assert.equal(restored.camera.playerVisible, true);
  assert.equal(restored.pixelRatio, 1);
  assert.equal(restored.shadows, true);
  console.log('8. Play settings paused the simulation, changed the framebuffer and persisted across reload.');
  await checkDaylight(page);
}

async function checkDaylight(page) {
  await page.goto(new URL('/play?map=alder-bay', page.url()).href);
  const stats = () => page.evaluate(() => window.__playStats.snapshot());
  const open = () => page.getByRole('button', { name: 'Settings', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings', exact: true });
  const rate = dialog.getByRole('combobox', { name: 'Clock speed' });
  const time = dialog.getByLabel('Set exact time');
  const done = () => dialog.getByRole('button', { name: 'Done', exact: true }).click();
  const preset = (name) => dialog.getByRole('button', { name, exact: true }).click();
  const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  await open();
  await rate.selectOption('0');
  const scrub = dialog.getByRole('slider', { name: 'Time of day' });
  await scrub.press('Home');
  await scrub.press('ArrowRight');
  assert.equal((await stats()).clockMinutes, 1, 'Keyboard scrubbing honours individual minutes');
  assert.equal(await time.inputValue(), '00:01');
  for (const view of ['Town view', 'First person']) {
    await dialog.getByRole('radio', { name: view, exact: true }).check();
    await preset('Noon');
    const noon = await measureFrame(page);
    await preset('Dusk');
    const dusk = await measureFrame(page);
    await preset('Midnight');
    const night = await measureFrame(page);
    assert.equal((await stats()).clockMinutes, 0);
    assert.ok(
      luminance(noon.ground) > luminance(night.ground) + 25,
      view + ' should darken the ground at night',
    );
    assert.ok(
      luminance(noon.skyline) > luminance(night.skyline) + 25,
      view + ' should darken the skyline at night',
    );
    assert.ok(luminance(night.ground) > 4, view + ' should preserve readable ground at midnight');
    assert.ok(
      dusk.ground[0] / dusk.ground[2] > night.ground[0] / night.ground[2],
      view + ' should be warmer at dusk',
    );
    assert.equal(new Set([noon.hash, dusk.hash, night.hash]).size, 3);
    console.log(
      view +
        ' ground luminance at noon / dusk / midnight: ' +
        [noon, dusk, night].map((frame) => luminance(frame.ground).toFixed(1)).join(' / '),
    );
  }

  await dialog.getByRole('radio', { name: 'Town view', exact: true }).check();
  for (const speed of [0, 1, 60, 600, 3600]) {
    await preset('Midnight');
    await time.fill('23:59');
    await time.press('Tab');
    await rate.selectOption(String(speed));
    const paused = await stats();
    assert.equal(paused.clockMinutes, 1439);
    await done();
    const initialX = (await stats()).player.x;
    await page.keyboard.down('d');
    let before, after;
    try {
      await page.waitForFunction((x) => window.__playStats.snapshot().player.x > x + 0.1, initialX);
      before = await stats();
      await page.waitForFunction((t) => window.__playStats.snapshot().time >= t + 0.45, before.time);
      after = await stats();
    } finally {
      await page.keyboard.up('d');
    }
    const elapsed = after.time - before.time;
    assert.ok(
      Math.abs((after.player.x - before.player.x) / elapsed - 3.15) < 0.02,
      'Walk speed at ' + speed + '×',
    );
    assert.equal(after.mode, 'walking');
    assert.ok(
      Math.abs(
        Math.hypot(after.resident.x - before.resident.x, after.resident.z - before.resident.z) / elapsed -
          0.56,
      ) < 0.02,
      'Resident walk speed at ' + speed + '×',
    );
    await open();
    const now = await stats();
    const expected = (1439 + ((now.time - paused.time) * speed) / 60) % 1440;
    assert.ok(
      Math.abs(now.clockMinutes - expected) < 0.001,
      'Clock rate and midnight rollover at ' + speed + '×',
    );
    const liveControl = Number(await scrub.inputValue());
    assert.ok(Math.abs(liveControl - now.clockMinutes) < 1, 'Opening Settings shows the current minute');
    if (speed === 3600) {
      assert.ok(now.clockMinutes < 180, 'Passed midnight');
      await dialog.getByText('Shadows', { exact: true }).click();
      assert.equal(
        (await stats()).clockMinutes,
        now.clockMinutes,
        'Other graphics controls preserve the preview time',
      );
      await rate.selectOption('1');
      assert.equal(
        (await stats()).clockMinutes,
        now.clockMinutes,
        'Changing speed preserves the current moment',
      );
      await rate.selectOption('3600');
      await time.fill('23:59');
      await time.press('Tab');
      assert.equal(
        (await stats()).clockMinutes,
        1439,
        'Re-selecting the saved time resets the running clock',
      );
    }
  }
  await page.reload();
  await page.waitForFunction(() => window.__playStats?.snapshot().time > 0.1);
  const loaded = await stats();
  assert.equal(loaded.settings.timeOfDay, 1439);
  assert.equal(loaded.settings.timeScale, 3600);
  assert.ok(
    Math.abs(loaded.clockMinutes - ((1439 + loaded.time * 60) % 1440)) < 0.001,
    'Restart uses selected start time and rate',
  );
  await open();
  await dialog.getByRole('button', { name: 'Restore defaults' }).click();
  assert.equal((await stats()).clockMinutes, 720);
  await done();
  console.log(
    '9. Scrubbed both cameras through noon, dusk and midnight. All clock rates preserved player and resident speeds.',
  );
}
