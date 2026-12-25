import { expect, test } from '@playwright/test';
import { openReady, useDemo } from './helpers';

test.beforeEach(async ({ context }) => useDemo(context, { account: 'usr_admin' }));

test('moves between pages with the bottom menu', async ({ page }) => {
  await openReady(page, '/bn/admin');
  await page
    .getByRole('navigation', { name: 'প্রধান মেনু' })
    .getByRole('link', { name: 'নোটিশ' })
    .tap();
  await expect(page).toHaveURL('/bn/admin/notices');
});

test('opens the account drawer and switches workspace', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'More' }).tap();
  const drawer = page.getByRole('dialog', { name: 'Your account' });
  await expect(drawer.getByText('Farhana Sultana')).toBeVisible();
  await drawer.getByRole('button', { name: /Workspace/ }).tap();
  await page.getByRole('menuitemradio', { name: 'HR and staff' }).tap();
  await expect(page).toHaveURL('/en/hr');
});

test('main controls are at least 44px tall', async ({ page }) => {
  await openReady(page, '/en/admin');
  await expect(page.getByRole('button', { name: /^Approve/ }).first()).toBeVisible();
  const small = await page
    .locator('header button, main button, nav a, nav button')
    .evaluateAll((nodes) =>
      nodes
        .map((node) => ({
          box: node.getBoundingClientRect(),
          name: node.getAttribute('aria-label') ?? node.textContent,
        }))
        .filter(({ box }) => box.width > 0 && box.height < 44)
        .map(({ box, name }) => `${name}: ${box.height}`),
    );
  expect(small).toEqual([]);
});
