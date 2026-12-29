import { expect, test } from '@playwright/test';
import { main, openAs } from './discipline-journey';
import { horizontalOverflow, openReady, setDemo } from './helpers';
import { keeper, money, payInCash } from './inventory-journey';

test('a sale works with the thumb on a phone', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, keeper, '/en/inventory/sell');
  const badge = main(page)
    .getByRole('button', { name: /School badge/ })
    .first();
  await badge.tap();
  await badge.tap();
  await expect(main(page).getByText('School badge: 2 in the cart')).toBeVisible();
  await main(page).getByRole('button', { name: 'One School badge less' }).tap();
  await main(page).getByRole('button', { name: 'Exact amount' }).tap();
  await expect(main(page).getByLabel('Cash received')).toHaveValue('60.00');
  await payInCash(page, '100');
  await expect(main(page).getByText(`${money(6_000)} paid`)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

for (const [path, account] of [
  ['/inventory', 'usr_selina'],
  ['/inventory/items', 'usr_selina'],
  ['/inventory/requisitions/new', 'usr_selina'],
  ['/inventory/deliveries', 'usr_selina'],
  ['/inventory/sell', 'usr_selina'],
  ['/inventory/reports', 'usr_selina'],
  ['/finance/payables', 'usr_jahangir'],
  ['/admin/purchasing', 'usr_mahbub'],
] as const) {
  test(`every control on ${path} is at least 44px tall`, async ({ page, context }) => {
    await setDemo(context, { account });
    await openReady(page, `/en${path}`);
    const small = await page
      // The whole line of a checkbox or a radio can be pressed, so its box may be smaller.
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
