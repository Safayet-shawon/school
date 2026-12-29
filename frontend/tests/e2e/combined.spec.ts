import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { confirmStep } from './finance-journey';
import {
  answerOf,
  horizontalOverflow,
  openReady,
  setDemo,
  signInAs,
  tablesTooWide,
} from './helpers';
import { booksBalance, payableOf, prepareOctober, sendForm } from './hr-journey';
import {
  itemNow,
  keeper,
  papers,
  payInCash,
  scan,
  storeAgrees,
  wholeJourney as buyAndSell,
} from './inventory-journey';

/*
 * Goods and salaries in one school. Each has its own tests; here both are at work in the same
 * records, the same ledger and the same menus.
 */
test.beforeEach(async ({ context }) => setDemo(context, { account: keeper }));

const office = 'usr_jahangir';
interface Statement {
  income: { code: string; amountMinor: number }[];
  expenses: { code: string; amountMinor: number }[];
}
const amounts = async (page: Page) => {
  const { body } = await answerOf<Statement>(page, '/finance/reports/statement');
  const of = (lines: Statement['income'], code: string) =>
    lines.find((line) => line.code === code)?.amountMinor ?? 0;
  return {
    sales: of(body.income, '4200'),
    cost: of(body.expenses, '5200'),
    salaries: of(body.expenses, '5300'),
  };
};

test('a purchase, sales, a return and a payroll end in one set of books', async ({ page }) => {
  test.setTimeout(420_000);
  await openAs(page, office, '/en/finance');
  const before = await amounts(page);

  const { invoiceId } = await buyAndSell(page);
  const traded = await amounts(page);
  expect(traded.sales).toBe(before.sales + 36_000);
  expect(traded.cost).toBeGreaterThan(before.cost);
  expect(traded.salaries).toBe(before.salaries);

  const id = await prepareOctober(page);
  await confirmStep(page, 'Send for approval');
  await openAs(page, 'usr_mahbub', `/en/leadership/payroll/${id}`);
  await confirmStep(page, 'Approve');
  await expect(main(page).getByText('Approved, not yet paid')).toBeVisible();

  // The person who paid the supplier pays the salaries, out of the same account.
  await openAs(page, office, `/en/finance/salaries/${id}`);
  await main(page).getByRole('button', { name: 'Record a payout' }).click();
  await sendForm(page, 'Record payout', async () => {
    await choose(page, 'Paid from', /bank/i);
    await dialog(page).getByLabel('Reference').fill('DEMO-BANK-BOTH');
  });
  await expect(main(page).getByText(/DEMO-BANK-BOTH/)).toBeVisible();
  expect((await payableOf(page, id)).settledMinor).toBeGreaterThan(0);
  await booksBalance(page);
  const after = await amounts(page);
  expect(after.salaries).toBeGreaterThan(traded.salaries);
  expect({ ...after, salaries: 0 }).toEqual({ ...traded, salaries: 0 });

  // Neither touched the records of the other: the invoice is still paid, the shop still agrees.
  await openReady(page, `/en/finance/payables/${invoiceId}`);
  await expect(main(page).getByText('Paid', { exact: true }).first()).toBeVisible();
  await openAs(page, 'usr_mahbub', '/en/leadership');
  await storeAgrees(page);
});

test('money that somebody does not see in full is paid out by somebody else', async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin');
  type Role = { id: string; version: number; permissions: string[] };
  const { body: roles } = await answerOf<Role[]>(page, '/access/roles');
  const { version, permissions } = roles.find(({ id }) => id === 'finance')!;
  const role = (at: number, list: string[]) =>
    page.request.put('/api/v1/access/roles/finance', {
      data: { version: at, permissions: list, reason: 'Salaries are paid by somebody else' },
    });
  expect(
    (
      await role(
        version,
        permissions.filter((permission) => !permission.startsWith('payroll.')),
      )
    ).ok(),
  ).toBe(true);

  await signInAs(context, office);
  await openReady(page, '/en/finance/payables');
  const bill = (await papers(page, '/procurement/invoices?pageSize=100')).find((row) =>
    ['unpaid', 'partially_paid'].includes(row.status),
  )!;
  const pay = async (locale: string, button: string, amount: string, reference: string) => {
    await openReady(page, `/${locale}/finance/payables/${bill.id}`);
    await main(page).getByRole('button', { name: button }).click();
    await dialog(page).getByLabel(amount).first().fill('1');
    await dialog(page).getByLabel(reference).first().fill('TRY-1');
    await dialog(page).getByRole('button', { name: button }).click();
  };
  await pay('en', 'Pay the supplier', 'Amount', 'Reference');
  await expect(
    dialog(page)
      .getByText(/You cannot see everything that is in this account/)
      .last(),
  ).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1440, height: 900 });

  // With the permission back, the same amount is paid.
  await signInAs(context, 'usr_farhana');
  await openReady(page, '/en/admin');
  expect((await role(version + 1, permissions)).ok()).toBe(true);
  await signInAs(context, office);
  await pay('en', 'Pay the supplier', 'Amount', 'Reference');
  await expect(dialog(page)).toBeHidden();
  await booksBalance(page);
});

test('the counter sells while the payroll waits, and each person finds only their own work', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const menu = page.getByRole('navigation');
  const id = await prepareOctober(page);
  await expect(menu.getByRole('link', { name: /Payroll/ }).first()).toBeVisible();
  await expect(menu.locator('a[href*="/inventory"]')).toHaveCount(0);
  await page.goto('/en/inventory');
  await expect(page).toHaveURL(/\/unauthorized/);

  await openAs(page, keeper, '/en/inventory/sell');
  await expect(menu.locator('a[href*="/hr/"]')).toHaveCount(0);
  const { available } = await itemNow(page, 'BK-MAT-09');
  await scan(page, 'BK-MAT-09');
  await payInCash(page, '200');
  await expect(main(page).getByText(/Give back/)).toBeVisible();
  expect((await itemNow(page, 'BK-MAT-09')).available).toBe(available - 1);
  expect((await answerOf(page, `/payroll/runs/${id}`)).status).toBe(403);
  await page.goto('/en/hr');
  await expect(page).toHaveURL(/\/unauthorized/);

  // The keeper is employed here too, and has the own attendance and payslips next to the shop.
  await openReady(page, '/en/inventory/my-work');
  await expect(menu.locator('a[href$="/inventory/my-work"]').first()).toBeVisible();
});

for (const [path, account] of [
  ['/inventory/my-work', keeper],
  ['/inventory/my-work/attendance', keeper],
  ['/finance/payables', office],
  ['/finance/salaries', office],
  ['/admin/purchasing', 'usr_farhana'],
  ['/admin/payroll', 'usr_farhana'],
] as const) {
  test(`${path} fits every screen beside the other module`, async ({ page, context }) => {
    test.setTimeout(120_000);
    await setDemo(context, { account });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const locale of ['en', 'bn']) {
      await openReady(page, `/${locale}${path}`);
      for (const width of [1440, 1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await horizontalOverflow(page), `${locale} ${width}`).toBeLessThanOrEqual(0);
        expect(await tablesTooWide(page), `${locale} ${width}`).toEqual([]);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
    }
  });
}
