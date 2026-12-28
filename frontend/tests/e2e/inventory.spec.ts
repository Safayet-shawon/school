import { expect, test } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { confirmStep } from './finance-journey';
import { answerOf, openReady, setDemo, signInAs } from './helpers';
import {
  arrivedAt,
  head,
  itemNow,
  keeper,
  money,
  office,
  papers,
  payInCash,
  scan,
  storeAgrees,
  tahmid,
  wholeJourney,
} from './inventory-journey';

test('books run low, are bought, sold to a student and partly brought back', async ({ page }) => {
  test.setTimeout(300_000);
  await wholeJourney(page);
});

test('the counter works by keyboard and says what is wrong', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, keeper, '/en/inventory/sell');
  const search = main(page).getByRole('searchbox', { name: 'Search or scan' });
  await expect(search).toBeFocused();
  const sales = (await papers(page, '/store/sales')).length;

  await search.fill('no-such-code');
  await search.press('Enter');
  await expect(main(page).getByText('No item has the code no-such-code')).toBeVisible();
  await search.fill('');
  // Nothing in the cart: the payment does not open.
  await page.keyboard.press('F9');
  await expect(main(page).getByText('Put something into the cart first')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toBeHidden();

  // The arrow keys choose among what was found.
  await search.fill('ball pen');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(main(page).getByText('Ball pen, blue: 1 in the cart')).toBeVisible();
  const amount = main(page).getByRole('textbox', { name: 'Quantity of Ball pen, blue' });
  await amount.fill('9999');
  await expect(main(page).getByText(/^Only \d+ of Ball pen, blue left$/)).toBeVisible();
  await amount.fill('4');

  // More than a tenth off needs somebody with more rights, and less cash than the total is refused.
  await main(page).getByLabel('Discount in taka').fill('10');
  await main(page).getByLabel('Why this discount?').fill('A friend');
  await main(page).getByLabel('Cash received').fill('5');
  await page.keyboard.press('F9');
  await expect(main(page).getByText(/Somebody with more rights/)).toBeVisible();
  await main(page).getByLabel('Discount in taka').fill('');
  await expect(main(page).getByText('This is less than the total')).toBeVisible();
  await page.keyboard.press('F2');
  await expect(search).toBeFocused();

  // F9 opens the question and F9 answers it.
  await main(page).getByLabel('Cash received').fill('50');
  await page.keyboard.press('F9');
  await expect(page.getByRole('alertdialog')).toContainText('Sell for');
  await page.keyboard.press('F9');
  await expect(main(page).getByText(`${money(4_000)} paid`)).toBeVisible();
  await expect(main(page).getByText(`Give back ${money(1_000)}`)).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'Shop receipt' })).toBeVisible();
  expect(await papers(page, '/store/sales')).toHaveLength(Math.min(sales + 1, 10));

  // Enter goes on to the next customer, with an empty cart and the cursor in the search.
  await page.keyboard.press('Enter');
  await expect(main(page).getByText('The cart is empty')).toBeVisible();
  await expect(search).toBeFocused();
});

test('a payment that is not confirmed sells nothing', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, keeper, '/en/inventory/sell');
  const before = await itemNow(page, 'UN-TIE-01');
  const books = await storeAgrees(page);
  const start = async () => {
    await scan(page, 'UN-TIE-01');
    await main(page).getByRole('radio', { name: 'bKash' }).click();
    await main(page)
      .getByRole('button', { name: /^Check and pay/ })
      .click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Start the payment' }).click();
    await expect(main(page).getByText(/^Waiting for bKash/)).toBeVisible();
  };
  await start();
  await expect(main(page).getByText('Shop receipt')).toHaveCount(0);
  // The tie is held for this customer, but it is still in the shop and in the books.
  let now = await itemNow(page, 'UN-TIE-01');
  expect([now.onHand, now.available]).toEqual([before.onHand, before.available - 1]);
  expect((await storeAgrees(page)).shop.revenueMinor).toBe(books.shop.revenueMinor);

  await confirmStep(page, 'Payment failed');
  await expect(main(page).getByText('The payment failed')).toBeVisible();
  await expect(main(page).getByText('Shop receipt')).toHaveCount(0);
  now = await itemNow(page, 'UN-TIE-01');
  expect([now.onHand, now.available]).toEqual([before.onHand, before.available]);

  await main(page).getByRole('button', { name: 'Next customer' }).click();
  await start();
  await confirmStep(page, 'Payment confirmed');
  await expect(main(page).getByText(`${money(15_000)} paid`)).toBeVisible();
  expect((await itemNow(page, 'UN-TIE-01')).onHand).toBe(before.onHand - 1);
  expect((await storeAgrees(page)).shop.revenueMinor).toBe(books.shop.revenueMinor + 15_000);
});

test('pressing twice, or two windows, sell the last goods only once', async ({ page, context }) => {
  test.setTimeout(120_000);
  await openAs(page, keeper, '/en/inventory/sell');
  const before = await itemNow(page, 'BK-ENG-09');
  await scan(page, 'BK-ENG-09');
  await main(page).getByLabel('Cash received').fill('160');
  await page.keyboard.press('F9');
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Cash received, sell' })
    .dblclick();
  await expect(main(page).getByText(`${money(16_000)} paid`)).toBeVisible();
  expect((await itemNow(page, 'BK-ENG-09')).onHand).toBe(before.onHand - 1);

  // Both windows fill the cart with everything the shop has left.
  await main(page).getByRole('button', { name: 'Next customer' }).click();
  const other = await context.newPage();
  await openReady(other, '/en/inventory/sell');
  for (const window of [page, other]) {
    await scan(window, 'BK-ENG-09');
    await main(window)
      .getByRole('textbox', { name: /^Quantity of English/ })
      .fill('17');
  }
  await payInCash(page, '5000');
  await expect(main(page).getByText(`${money(272_000)} paid`)).toBeVisible();
  await payInCash(other, '5000');
  await expect(other.getByRole('alertdialog')).toContainText('There is not that much available');
  expect((await itemNow(page, 'BK-ENG-09')).onHand).toBe(before.onHand - 18);
  await storeAgrees(page);
});

test('a refused request stays refused, and tells why', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, keeper, '/en/inventory/requisitions/new');
  const form = main(page);
  await form.getByRole('button', { name: 'Save as draft' }).click();
  await expect(form.getByText('Add at least one item')).toBeVisible();
  await choose(page, 'Department', 'Office');
  await form.getByLabel('Budget code').fill('OFFICE');
  await form.getByLabel('What is it for?').fill('Markers for the office.');
  await form.getByLabel('Needed by').fill('2026-12-01');
  await form.getByRole('searchbox', { name: 'Add an item' }).fill('marker');
  await form.getByRole('button', { name: /Whiteboard marker/ }).click();
  await form.getByLabel('Estimated price of one').fill('45');
  await form.getByRole('button', { name: 'Save as draft' }).click();
  const id = await arrivedAt(page, 'requisitions');
  await confirmStep(page, 'Send for approval');
  await openAs(page, head, `/en/leadership/purchasing/requisitions/${id}`);
  await confirmStep(page, /^Do not approve/, 'There are enough in the cupboard.');
  await openAs(page, keeper, `/en/inventory/requisitions/${id}`);
  await expect(main(page).getByText('Not approved').first()).toBeVisible();
  await expect(main(page).getByText(/There are enough in the cupboard/)).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Ask suppliers for prices' })).toHaveCount(0);
});

test('a count changes the stock only after somebody else agrees', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, keeper, '/en/inventory/adjustments');
  const before = await itemNow(page, 'OF-A4-80');
  await main(page).getByRole('button', { name: 'Report damage or a mistake' }).click();
  await choose(page, 'Store', 'Main store');
  await dialog(page).getByRole('searchbox').fill('A4 paper');
  await dialog(page)
    .getByRole('button', { name: /A4 paper/ })
    .click();
  await dialog(page).getByLabel('How many').fill('2');
  await dialog(page).getByLabel('Reason').fill('Rain came through the window');
  await dialog(page).getByRole('button', { name: 'Ask for approval' }).click();
  await expect(dialog(page)).toBeHidden();
  expect((await itemNow(page, 'OF-A4-80')).onHand).toBe(before.onHand);
  const asked = (await papers(page, '/inventory/adjustments?status=requested'))[0]!;
  await openAs(page, head, `/en/admin/purchasing/adjustments/${asked.id}`);
  await confirmStep(page, /^Approve/);
  expect((await itemNow(page, 'OF-A4-80')).onHand).toBe(before.onHand - 2);
  await storeAgrees(page);
});

test('every person reaches only their own part', async ({ page, context }) => {
  test.setTimeout(180_000);
  await openAs(page, keeper, '/en/inventory/suppliers');
  const [supplier] = await papers(page, '/procurement/suppliers');
  const [order] = await papers(page, '/procurement/orders');
  const [bill] = await papers(page, '/procurement/invoices');

  // The store does not pay and does not see the bank account.
  await openReady(page, `/en/inventory/suppliers/${supplier!.id}`);
  await expect(main(page).getByText(/Only people who pay suppliers/)).toBeVisible();
  await expect(main(page).getByText(/0000-1111/)).toHaveCount(0);
  await openReady(page, `/en/inventory/invoices/${bill!.id}`);
  await expect(main(page).getByRole('button', { name: 'Pay the supplier' })).toHaveCount(0);
  for (const path of [
    '/en/finance/payables',
    '/en/admin/purchasing',
    '/en/leadership/purchasing',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/unauthorized/);
  }

  // The accountant sees it, and has no way into the stores.
  await signInAs(context, office);
  await openReady(page, `/en/finance/payables/suppliers/${supplier!.id}`);
  await expect(main(page).getByText(/0000-1111/)).toBeVisible();
  await page.goto('/en/inventory/sell');
  await expect(page).toHaveURL(/\/unauthorized/);

  // Teachers, students and guardians get nothing, on the page or from the API.
  for (const account of ['usr_nasrin', 'usr_tahmid', 'usr_shirin']) {
    await signInAs(context, account);
    await page.goto('/en/inventory');
    await expect(page).toHaveURL(/\/unauthorized/);
    for (const path of [
      '/inventory/items',
      `/procurement/orders/${order!.id}`,
      `/procurement/suppliers/${supplier!.id}`,
      '/store/sales',
      `/store/students?q=${tahmid}`,
    ]) {
      expect([account, path, (await answerOf(page, path)).status]).toEqual([account, path, 403]);
    }
  }

  // Another school does not know these records at all.
  await context.clearCookies();
  await setDemo(context, { account: 'usr_farhana', tenant: 'meghna' });
  await page.goto('/en/admin');
  const { status } = await answerOf(page, `/procurement/orders/${order!.id}`);
  expect([401, 403, 404]).toContain(status);
});
