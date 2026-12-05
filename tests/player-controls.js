// Drive the same controls a player uses, including the per-instance tool picker.
export function playerControls(page) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  async function openPanel(name) {
    await button(name).click();
    const dialog = page.getByRole('dialog', { name, exact: true });
    await dialog.waitFor();
    return dialog;
  }
  async function go(targetId) {
    const places = await openPanel('Places');
    await places.locator('[data-destination="' + targetId + '"]').click();
    await places.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => window.__playStats.snapshot().playerMode !== 'walking', null, {
      timeout: 90000,
    });
  }
  async function act(type, label) {
    if (type === 'equip') {
      const pockets = await openPanel('Pockets');
      await pockets.locator('[data-pocket-instance]').filter({ hasText: label }).first().click();
      await pockets.locator('[data-verb="equip"]').click();
      await pockets.locator('[data-verb="stow"]').waitFor();
      await page.keyboard.press('Escape');
      await pockets.waitFor({ state: 'hidden' });
      return;
    }
    const interact = await openPanel('Interact');
    if (['buy', 'sell', 'order', 'collect', 'quote'].includes(type)) {
      await interact.getByLabel('Market activity').selectOption(type);
    }
    let choices = interact.locator('[data-verb="' + type + '"]');
    if (label) choices = choices.filter({ hasText: label });
    await choices.first().click();
    await interact.waitFor({ state: 'hidden' });
  }
  return { go, act, openPanel };
}
