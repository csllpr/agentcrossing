// Follow notebook routes, then frame each activity family through both lenses.
export async function visualTour({ id, name, page, button, go, act, camera, capture }) {
  await button('New Game').click();
  await button('Start in ' + name).click();
  await page.waitForFunction(() => !!window.__playStats);
  await act('pace', 'run');
  const sites = [
    'green',
    'orchard',
    'quarry',
    'dig',
    'patch',
    'workshop',
    'kitchen',
    'chest',
    'shop',
    'stream',
    'meadow',
    'balloon',
    'museum',
    'mailbox',
  ];
  for (const site of sites) {
    await go('life:' + site);
    await capture(site + '-town');
    await camera('First person');
    // Inspect the working surface from one step back, looking down at hand height.
    await page.keyboard.down('s');
    await page.waitForTimeout(180);
    await page.keyboard.up('s');
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(190);
    await page.keyboard.up('ArrowDown');
    await capture(site + '-eye');
    await camera('Town view');
  }
  console.log(id + ' reached and framed all ' + sites.length + ' field facilities through both lenses.');
  await button('Save & Quit').click();
  await button('Continue').waitFor();
}
