import { expect, test } from '@playwright/test';
import { fees, wholeJourney } from './finance-journey';
import { horizontalOverflow, openReady, setDemo } from './helpers';

test('a guardian pays a fee on a phone', async ({ page }) => {
  test.setTimeout(180_000);
  await wholeJourney(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

for (const [path, account] of [
  ['/finance', 'usr_jahangir'],
  ['/finance/collect?studentId=std_rajarbag_tahmid', 'usr_jahangir'],
  ['/finance/invoices', 'usr_jahangir'],
  ['/finance/invoices/batch', 'usr_jahangir'],
  ['/finance/dues', 'usr_jahangir'],
  ['/finance/requests', 'usr_jahangir'],
  ['/finance/ledger', 'usr_jahangir'],
  ['/finance/reconciliation', 'usr_jahangir'],
  ['/leadership/finance', 'usr_mahbub'],
  [fees.replace('/en', ''), 'usr_shirin'],
  [`${fees.replace('/en', '')}/pay`, 'usr_shirin'],
  ['/student/fees', 'usr_tahmid'],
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
