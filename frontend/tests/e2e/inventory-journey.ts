import { expect, type Page } from '@playwright/test';
import { formatMinor } from '../../src/platform/finance/money';
import { choose, dialog, main, openAs } from './discipline-journey';
import { confirmStep, lastPart } from './finance-journey';
import { answerOf } from './helpers';

export const money = (minor: number) => formatMinor(minor, 'en');
export const keeper = 'usr_selina';
export const head = 'usr_mahbub';
export const office = 'usr_jahangir';
export const tahmid = 'std_rajarbag_tahmid';

interface Listed<T> {
  items: T[];
}
interface Named {
  id: string;
  number: string;
  status: string;
}
export interface Item {
  id: string;
  sku: string;
  onHand: number;
  available: number;
  notValued: number;
  valueMinor: number;
}
interface StockReport {
  valueMinor: number;
  ledgerMinor: number;
}
interface ShopReport {
  revenueMinor: number;
  costMinor: number;
  profitMinor: number;
  ledgerRevenueMinor: number;
  ledgerCostMinor: number;
}

export const itemNow = async (page: Page, sku: string) =>
  (await answerOf<Listed<Item>>(page, `/inventory/items?q=${sku}`)).body.items.find(
    (item) => item.sku === sku,
  )!;
export const papers = async (page: Page, path: string) =>
  (await answerOf<Listed<Named>>(page, path)).body.items;

/** Debit and credit are equal, and the stores and the shop say the same as the ledger. */
export async function storeAgrees(page: Page) {
  const stock = (await answerOf<StockReport>(page, '/inventory/report')).body;
  expect(stock.valueMinor).toBe(stock.ledgerMinor);
  const shop = (await answerOf<ShopReport>(page, '/store/report')).body;
  expect(shop.revenueMinor).toBe(shop.ledgerRevenueMinor);
  expect(shop.costMinor).toBe(shop.ledgerCostMinor);
  expect(shop.profitMinor).toBe(shop.revenueMinor - shop.costMinor);
  return { stock, shop };
}

/** Opens a drawer, fills it in and waits until it was saved. */
export async function fillDrawer(
  page: Page,
  open: string | RegExp,
  send: string,
  fill: () => Promise<void>,
) {
  await main(page).getByRole('button', { name: open }).first().click();
  await expect(dialog(page)).toBeVisible();
  await fill();
  await dialog(page).getByRole('button', { name: send, exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

export async function arrivedAt(page: Page, place: string) {
  await expect(page).toHaveURL(new RegExp(`/${place}/(?!new)[^/?]+$`), { timeout: 40_000 });
  return lastPart(page);
}

/** Puts one item into the cart like a scanner: the code, and Enter. */
export async function scan(page: Page, code: string) {
  const search = main(page).getByRole('searchbox', { name: 'Search or scan' });
  await search.fill(code);
  await search.press('Enter');
  await expect(search).toHaveValue('');
}

export async function payInCash(page: Page, taka: string) {
  await main(page).getByLabel('Cash received').fill(taka);
  await page.keyboard.press('F9');
  const question = page.getByRole('alertdialog');
  await expect(question).toBeVisible();
  await question.getByRole('button', { name: 'Cash received, sell' }).click();
}

const workbook = 'BK-MAT-09';

/**
 * One purchase from the low-stock warning to the shop: asked for, approved, compared, ordered,
 * received in two parts, matched, paid, sold to a student and partly brought back. Everybody
 * works on their own page, and the figures are read from the API in between.
 */
export async function wholeJourney(page: Page) {
  page.setDefaultTimeout(20_000);

  // The store sees what runs low. The request is filled in already.
  await openAs(page, keeper, '/en/inventory');
  const start = await itemNow(page, workbook);
  await storeAgrees(page);
  await main(page)
    .getByRole('link', { name: /^Ask for more Mathematics workbook/ })
    .click();
  await expect(page).toHaveURL(/requisitions\/new\?itemId=/);
  const form = main(page);
  await expect(form.getByLabel('How many')).toHaveValue('60');
  await form.getByLabel('Budget code').fill('SHOP-02');
  await form.getByLabel('What is it for?').fill('Workbooks for the second half of the year.');
  await form.getByLabel('Needed by').fill('2026-12-05');
  await form.getByRole('button', { name: 'Save as draft' }).click();
  const requestId = await arrivedAt(page, 'requisitions');
  await confirmStep(page, 'Send for approval');
  await expect(main(page).getByText(/You asked for this yourself/)).toBeVisible();
  await expect(main(page).getByRole('button', { name: /^Approve/ })).toHaveCount(0);

  await openAs(page, head, '/en/admin/purchasing');
  await expect(main(page).locator(`a[href$="/requisitions/${requestId}"]`)).toBeVisible();
  await openAs(page, head, `/en/admin/purchasing/requisitions/${requestId}`);
  await confirmStep(page, /^Approve/);

  // Two suppliers answer. The better one is chosen with a reason, and somebody else agrees.
  await openAs(page, keeper, `/en/inventory/requisitions/${requestId}`);
  await fillDrawer(page, 'Ask suppliers for prices', 'Ask suppliers for prices', async () => {
    await dialog(page).getByRole('checkbox', { name: 'Demo Book Centre' }).click();
    await dialog(page).getByRole('checkbox', { name: 'Demo Paper House' }).click();
    await dialog(page).getByLabel('Answers until').fill('2026-11-20');
  });
  const compareId = await arrivedAt(page, 'quotations');
  for (const [name, price, days, quality] of [
    ['Demo Book Centre', '142', '5', '4, good'],
    ['Demo Paper House', '139.50', '20', '2, weak'],
  ] as const) {
    await fillDrawer(page, 'Write down a price', 'Save', async () => {
      const supplier = dialog(page).getByRole('combobox', { name: 'Supplier' });
      if (!(await supplier.textContent())?.includes(name)) await choose(page, 'Supplier', name);
      await dialog(page).getByLabel('Number of the offer').fill(`OFFER-${days}`);
      await dialog(page).getByLabel('Price of one').fill(price);
      await dialog(page).getByLabel('Days until delivery').fill(days);
      await choose(page, 'Quality', quality);
      await dialog(page).getByLabel('Valid until').fill('2026-12-31');
    });
  }
  await expect(main(page).getByText('Lowest price')).toBeVisible();
  await main(page)
    .getByRole('listitem')
    .filter({ hasText: 'Demo Book Centre' })
    .getByRole('button', { name: /^Choose this offer/ })
    .click();
  await dialog(page)
    .or(page.getByRole('alertdialog'))
    .getByRole('textbox')
    .fill('Two weeks faster, and the paper is better.');
  await dialog(page)
    .or(page.getByRole('alertdialog'))
    .getByRole('button', { name: /^Choose this offer/ })
    .click();
  await expect(main(page).getByText('Choice: Demo Book Centre')).toBeVisible();
  await openAs(page, head, `/en/admin/purchasing/quotations/${compareId}`);
  await confirmStep(page, /^Approve/);

  // The order is written, approved and sent. None of this touches the stock.
  await openAs(page, keeper, `/en/inventory/quotations/${compareId}`);
  await fillDrawer(page, 'Write the order', 'Write the order', async () => {
    await choose(page, 'Deliver to', 'School shop');
    await dialog(page).getByLabel('Expected on').fill('2026-11-24');
  });
  const orderId = await arrivedAt(page, 'orders');
  await confirmStep(page, 'Send for approval');
  await openAs(page, head, `/en/admin/purchasing/orders/${orderId}`);
  await confirmStep(page, /^Approve/);
  await openAs(page, keeper, `/en/inventory/orders/${orderId}`);
  await confirmStep(page, 'Mark as sent');
  expect(await itemNow(page, workbook)).toMatchObject({ onHand: start.onHand });

  // Half of it comes. More than was ordered is refused, and so is the same delivery twice.
  const receive = async (good: string, note: string) => {
    await main(page).getByRole('button', { name: 'Receive goods' }).click();
    await dialog(page).getByLabel('Number on the delivery note').fill(note);
    await dialog(page).getByLabel('Received on').fill('2026-11-17');
    await dialog(page).getByLabel('Good', { exact: true }).fill(good);
  };
  const saveDelivery = () =>
    dialog(page).getByRole('button', { name: 'Save the delivery' }).click();
  await receive('61', 'BC-901');
  await saveDelivery();
  await expect(dialog(page).getByText('This is more than is still to come').last()).toBeVisible();
  await dialog(page).getByLabel('Good', { exact: true }).fill('38');
  await dialog(page).getByLabel('Damaged', { exact: true }).fill('2');
  await dialog(page).getByLabel('What was wrong').fill('Two covers were torn');
  await saveDelivery();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Partly received').first()).toBeVisible();
  let now = await itemNow(page, workbook);
  expect(now).toMatchObject({
    onHand: start.onHand + 38,
    available: start.available,
    notValued: start.notValued + 38,
  });
  await receive('5', 'BC-901');
  await saveDelivery();
  await expect(dialog(page).getByText('This is already in the records').last()).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  // The drawer asks before it forgets what was typed.
  const leave = page.getByRole('alertdialog');
  if (await leave.isVisible().catch(() => false)) await leave.getByRole('button').last().click();
  await expect(dialog(page)).toBeHidden();

  // The supplier asks for two more than arrived. Only what arrived is approved.
  await openAs(page, keeper, `/en/inventory/orders/${orderId}`);
  await fillDrawer(page, 'Write down the invoice', 'Save and compare', async () => {
    await dialog(page).getByLabel('Invoice number of the supplier').fill('DBC-771');
    await dialog(page).getByLabel('Invoice date').fill('2026-11-17');
    await dialog(page).getByLabel('Pay until').fill('2026-12-17');
    await dialog(page).getByLabel('Quantity on the invoice').fill('40');
  });
  const invoiceId = await arrivedAt(page, 'invoices');
  await expect(main(page).getByText('The invoice does not match')).toBeVisible();
  await openAs(page, office, `/en/finance/payables/${invoiceId}`);
  await expect(main(page).getByRole('button', { name: 'Pay the supplier' })).toHaveCount(0);
  await openAs(page, head, `/en/admin/purchasing/invoices/${invoiceId}`);
  await fillDrawer(page, 'Approve for payment', 'Approve for payment', async () => {
    await expect(dialog(page).getByLabel('Quantity to pay')).toHaveValue('38');
    await dialog(page).getByLabel('Explanation').fill('Two damaged copies are not paid.');
  });
  await expect(main(page).getByText('Approved', { exact: true }).first()).toBeVisible();
  now = await itemNow(page, workbook);
  expect(now).toMatchObject({
    available: start.available + 38,
    notValued: start.notValued,
    valueMinor: start.valueMinor + 38 * 14_200,
  });

  // The accountant pays in two parts, and never more than is owed.
  await openAs(page, office, `/en/finance/payables/${invoiceId}`);
  const pay = async (taka: string, reference: string) => {
    await main(page).getByRole('button', { name: 'Pay the supplier' }).click();
    await dialog(page).getByLabel('Amount').fill(taka);
    await dialog(page).getByLabel('Reference').fill(reference);
    await dialog(page).getByRole('button', { name: 'Pay the supplier' }).click();
  };
  await pay('2000', 'DEMO-CHQ-2001');
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Partly paid').first()).toBeVisible();
  await pay('3396.01', 'DEMO-CHQ-2002');
  await expect(dialog(page).getByText('This is more than is still to pay')).toBeVisible();
  await dialog(page).getByLabel('Amount').fill('3396');
  await dialog(page).getByRole('button', { name: 'Pay the supplier' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Paid', { exact: true }).first()).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Pay the supplier' })).toHaveCount(0);

  // The shop sells three to a student. The sale stands on the student, not in the school fees.
  await openAs(page, keeper, '/en/inventory/sell');
  const before = await storeAgrees(page);
  await scan(page, workbook);
  await scan(page, workbook);
  await scan(page, workbook);
  await main(page).getByRole('textbox', { name: 'Student' }).fill('STU-60412');
  await main(page)
    .getByRole('button', { name: /Tahmid Rahman/ })
    .click();
  await payInCash(page, '600');
  await expect(main(page).getByText(`${money(54_000)} paid`)).toBeVisible();
  await expect(main(page).getByText(`Give back ${money(6_000)}`)).toBeVisible();
  await expect(
    main(page)
      .getByText(/Tahmid Rahman/)
      .first(),
  ).toBeVisible();
  expect(await itemNow(page, workbook)).toMatchObject({ available: start.available + 35 });
  const sold = await storeAgrees(page);
  expect(sold.shop.revenueMinor).toBe(before.shop.revenueMinor + 54_000);

  // One comes back. The money and the stock move only after somebody else agrees.
  await main(page).getByRole('link', { name: 'Open this sale' }).click();
  const saleId = await arrivedAt(page, 'sales');
  await main(page).getByRole('button', { name: 'Take goods back' }).click();
  const back = dialog(page);
  await back.getByLabel('How many').fill('4');
  await back.getByLabel('Reason').fill('Bought one too many');
  await back.getByRole('button', { name: 'Ask for approval' }).click();
  await expect(back.getByText('This is more than can still come back').last()).toBeVisible();
  await back.getByLabel('How many').fill('1');
  await back.getByRole('button', { name: 'Ask for approval' }).click();
  await expect(back).toBeHidden();
  expect(await itemNow(page, workbook)).toMatchObject({ available: start.available + 35 });
  await openAs(page, head, `/en/admin/purchasing/sales/${saleId}`);
  await confirmStep(page, /^Approve/);
  await expect(main(page).getByText('Partly returned').first()).toBeVisible();
  expect(await itemNow(page, workbook)).toMatchObject({ available: start.available + 36 });

  // In the end the stores, the shop and the ledger still tell the same story.
  const end = await storeAgrees(page);
  expect(end.shop.revenueMinor).toBe(before.shop.revenueMinor + 36_000);
  await openAs(page, office, '/en/finance/payables/reports');
  await expect(main(page).getByText('Matches the ledger').first()).toBeVisible();
  const books = (
    await answerOf<{ debitMinor: number; creditMinor: number }>(page, '/finance/accounts')
  ).body;
  expect(books.debitMinor).toBe(books.creditMinor);
  return { saleId, invoiceId, orderId };
}
