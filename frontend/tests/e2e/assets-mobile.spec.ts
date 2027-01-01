import { expect, test } from '@playwright/test';
import { fillIn, seeded } from './assets-journey';
import { dialog, main, openAs } from './discipline-journey';
import { horizontalOverflow, openReady, setDemo } from './helpers';

test('damage is reported on a phone, next to the asset', async ({ page }) => {
  await openAs(page, 'usr_roksana', '/en/campus/assets/register');
  await main(page).getByRole('link', { name: 'Hall projector' }).tap();
  await expect(main(page).getByRole('heading', { name: 'Hall projector' })).toBeVisible();
  await fillIn(page, 'Report damage or loss', 'Report damage or loss', async () => {
    await dialog(page).getByLabel('Describe it').fill('The lens cap is broken');
  });
  await expect(main(page).getByText('The lens cap is broken').first()).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

for (const [path, account] of [
  ['/campus', 'usr_roksana'],
  ['/campus/assets', 'usr_roksana'],
  ['/campus/assets/register', 'usr_roksana'],
  [`/campus/assets/register/${seeded('copier')}`, 'usr_roksana'],
  ['/campus/assets/registration', 'usr_roksana'],
  ['/campus/assets/maintenance', 'usr_roksana'],
  ['/campus/assets/register/print', 'usr_roksana'],
  ['/campus/assets/setup', 'usr_roksana'],
  ['/leadership/assets/disposals', 'usr_mahbub'],
  ['/admin/assets/reports', 'usr_farhana'],
  ['/teacher/my-work/assets', 'usr_nasrin'],
] as const) {
  test(`every control on ${path} is at least 44px tall`, async ({ page, context }) => {
    await setDemo(context, { account });
    await openReady(page, `/en${path}`);
    const small = await page
      .locator(
        'header button, main button:not([role=checkbox]):not([role=radio]), nav a, nav button',
      )
      .evaluateAll((nodes) =>
        nodes
          .map((node) => ({ height: node.getBoundingClientRect().height, name: node.textContent }))
          .filter(({ height }) => height > 0 && height < 43.99)
          .map(({ height, name }) => `${name}: ${height}`),
      );
    expect(small).toEqual([]);
  });
}
