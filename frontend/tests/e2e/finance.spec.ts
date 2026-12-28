import { expect, test } from '@playwright/test';
import { dialog, main, openAs } from './discipline-journey';
import {
  booksAgree,
  confirmStep,
  family,
  fees,
  money,
  providerAnswers,
  startPayment,
  tahmid,
  wholeJourney,
  type Family,
} from './finance-journey';
import { answerOf, openReady, ownRecords, setDemo, signInAs, totalOf } from './helpers';

test('a fee goes from the invoice to the receipt, the ledger and the family', async ({ page }) => {
  test.setTimeout(180_000);
  await wholeJourney(page);
});

test('a refused payment takes nothing and can be tried again', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_shirin', `${fees}/pay`);
  const before = await family(page);
  const open = before.invoices.find((row) => row.dueMinor > row.pendingMinor)!;
  await startPayment(page, open, '100');
  await providerAnswers(page, 'Payment refused');
  await expect(main(page).getByText('Payment not completed')).toBeVisible();
  let now = await family(page);
  expect([now.paidMinor, now.dueMinor]).toEqual([before.paidMinor, before.dueMinor]);

  await main(page).getByRole('link', { name: 'Try again' }).click();
  await startPayment(page, open, '100');
  await providerAnswers(page, 'Confirmed twice');
  await expect(main(page).getByText('Payment confirmed', { exact: true })).toBeVisible();
  await expect(main(page).getByText(/The second time was ignored/)).toBeVisible();
  now = await family(page);
  expect(now.paidMinor).toBe(before.paidMinor + 10_000);
  expect(now.receipts).toHaveLength(before.receipts.length + 1);
});

test('the desk takes cash, prints a receipt and pays an approved refund back', async ({ page }) => {
  test.setTimeout(180_000);
  await openAs(page, 'usr_jahangir', '/en/finance/collect');
  await main(page).getByRole('searchbox').fill('Tahmid Rahman');
  await main(page)
    .getByRole('button', { name: /Tahmid Rahman/ })
    .click();
  await expect(page).toHaveURL(/studentId=/);
  const amount = main(page).getByLabel('Amount in taka');

  // Too much, nothing and a minus are pointed out, and nothing is sent.
  const taken = await totalOf(page, '/finance/payments');
  for (const wrong of ['99999999', '0', '-5', '12.345', 'abc']) {
    await amount.fill(wrong);
    await main(page).getByRole('button', { name: 'Check and confirm' }).click();
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alertdialog')).toBeHidden();
  }
  expect(await totalOf(page, '/finance/payments')).toBe(taken);

  await amount.fill('250.75');
  await main(page).getByRole('button', { name: 'Check and confirm' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cash received' }).click();
  await expect(main(page).getByText(`${money(25_075)} received`)).toBeVisible();
  expect(await totalOf(page, '/finance/payments')).toBe(taken + 1);
  await main(page).getByRole('link', { name: 'Open receipt' }).click();
  await expect(main(page).getByRole('heading', { name: 'Money receipt' })).toBeVisible();
  const receiptId = new URL(page.url()).pathname.split('/').at(-1)!;
  const { body: receipt } = await answerOf<{ paymentId: string; number: string }>(
    page,
    `/finance/receipts/${receiptId}`,
  );

  await openReady(page, `/en/finance/payments/${receipt.paymentId}`);
  await main(page).getByRole('button', { name: 'Ask for a refund' }).click();
  await dialog(page).getByLabel('Amount to pay back').fill('300');
  await dialog(page).getByRole('textbox').last().fill('Paid for the wrong month');
  await dialog(page).getByRole('button', { name: 'Send for approval' }).click();
  await expect(dialog(page).getByLabel('Amount to pay back')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await dialog(page).getByLabel('Amount to pay back').fill('50.75');
  await dialog(page).getByRole('button', { name: 'Send for approval' }).click();
  await expect(dialog(page)).toBeHidden();

  // The office cannot approve what it asked for. The principal can, and pays nothing out.
  const { body: list } = await answerOf<{ items: { id: string; reference: string }[] }>(
    page,
    '/finance/refunds?status=requested&pageSize=100',
  );
  const refund = list.items[0]!;
  await openReady(page, '/en/finance/requests?tab=refunds');
  await expect(main(page).getByText(`Refund of ${money(5_075)}`)).toBeVisible();
  await expect(main(page).getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await openAs(page, 'usr_mahbub', '/en/leadership/finance?tab=refunds');
  await confirmStep(page, new RegExp(`^Approve( ?: ${refund.reference})?$`));
  await openAs(page, 'usr_jahangir', '/en/finance/requests?tab=refunds');
  await confirmStep(page, new RegExp(`^Pay out( ?: ${refund.reference})?$`));

  // The payment itself still says what it said, and the family sees both.
  const { body: kept } = await answerOf(page, `/finance/payments/${receipt.paymentId}`);
  expect(kept).toMatchObject({ status: 'confirmed', amountMinor: 25_075, refundedMinor: 5_075 });
  await booksAgree(page);
  await signInAs(page.context(), 'usr_shirin');
  const { receipts } = await family(page);
  expect(receipts.find((row) => row.id === receiptId)).toMatchObject({ refundedMinor: 5_075 });
});

test('another amount than expected waits for the office to look at it', async ({ page }) => {
  test.setTimeout(150_000);
  await openAs(page, 'usr_shirin', `${fees}/pay`);
  const before = await family(page);
  const open = before.invoices.find((row) => row.dueMinor > row.pendingMinor)!;
  const id = await startPayment(page, open, '100');
  await providerAnswers(page, 'Another amount');
  await expect(
    main(page)
      .getByText(/reported another amount|did not match/)
      .first(),
  ).toBeVisible();
  expect((await family(page)).paidMinor).toBe(before.paidMinor);

  await openAs(page, 'usr_jahangir', '/en/finance/reconciliation?status=open&kind=amount_mismatch');
  const row = main(page)
    .locator('li')
    .filter({ has: page.locator(`a[href$="/${id}"]`) });
  await expect(row).toBeVisible();
  await row.getByRole('button').first().click();
  const question = dialog(page).or(page.getByRole('alertdialog'));
  await question.getByRole('textbox').fill('Asked the provider, the family pays again');
  await question.getByRole('button').last().click();
  await expect(question).toBeHidden();
  await expect(row).toHaveCount(0);
  await booksAgree(page);
});

test('a statement of the provider is compared with the payments', async ({ page }) => {
  test.setTimeout(90_000);
  await openAs(page, 'usr_jahangir', '/en/finance/reconciliation?tab=settlements');
  const before = await totalOf(page, '/finance/settlements');
  await confirmStep(page, 'bKash statement');
  await expect.poll(() => totalOf(page, '/finance/settlements')).toBe(before + 1);
  await booksAgree(page);
});

test('a whole class is billed once, and every invoice is shown first', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_jahangir', '/en/finance/invoices/batch');
  const before = await totalOf(page, '/finance/invoices');
  const form = main(page);
  await form.getByRole('checkbox', { name: 'Class 9', exact: true }).click();
  await form.getByRole('checkbox', { name: 'Computer and laboratory' }).click();
  await form.getByRole('radio', { name: 'Once' }).click();
  await form.getByLabel('Due on').fill('2026-12-10');
  await form.getByRole('button', { name: 'Show the invoices' }).click();
  const issue = form.getByRole('button', { name: /^Issue \d+ invoices?$/ });
  await expect(issue).toBeVisible();
  expect(await totalOf(page, '/finance/invoices')).toBe(before);
  await issue.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Issue', exact: true }).click();
  await expect(form.getByText(/invoices? issued/)).toBeVisible();
  const after = await totalOf(page, '/finance/invoices');
  expect(after).toBeGreaterThan(before);

  await openReady(page, '/en/finance/invoices/batch');
  await form.getByRole('checkbox', { name: 'Class 9', exact: true }).click();
  await form.getByRole('checkbox', { name: 'Computer and laboratory' }).click();
  await form.getByRole('radio', { name: 'Once' }).click();
  await form.getByLabel('Due on').fill('2026-12-10');
  await form.getByRole('button', { name: 'Show the invoices' }).click();
  await expect(form.getByText('Nobody to bill')).toBeVisible();
  expect(await totalOf(page, '/finance/invoices')).toBe(after);
  await booksAgree(page);
});

test('nobody reaches money that is not theirs', async ({ page, context }) => {
  test.setTimeout(150_000);
  await ownRecords(page);
  const office = ['/finance', '/finance/ledger', '/finance/reports'];
  for (const account of ['usr_shirin', 'usr_tahmid', 'usr_nasrin']) {
    await signInAs(context, account);
    for (const path of office) {
      await page.goto(`/en${path}`);
      await expect(page, `${account} ${path}`).toHaveURL(/\/unauthorized/);
    }
    expect((await answerOf(page, '/finance/overview')).status).toBe(403);
  }
  // A guardian who writes another child into the address finds nothing there.
  await signInAs(context, 'usr_shirin');
  await page.goto('/en/guardian/children/std_rajarbag_s002/fees');
  await expect(main(page).getByRole('heading', { name: 'This is not available' })).toBeVisible();
  await expect(main(page).getByText('Overdue')).toHaveCount(0);
  expect((await answerOf(page, '/me/children/std_rajarbag_s002/fees')).status).toBe(404);
  await signInAs(context, 'usr_jahangir');
  await page.goto('/en/leadership/finance');
  await expect(page).toHaveURL(/\/unauthorized/);
});

test('changing the child or the person never shows the amounts of before', async ({ page }) => {
  await openAs(page, 'usr_shirin', fees);
  await expect(main(page).getByRole('heading', { level: 1 })).toContainText('Tahmid');
  const other = await answerOf<Family>(page, '/me/children/std_rajarbag_s001/fees');
  expect(other.status).toBe(200);
  await openReady(page, '/en/guardian/children/std_rajarbag_s001/fees');
  await expect(main(page).getByRole('heading', { level: 1 })).not.toContainText('Tahmid');
  await openAs(page, 'usr_tahmid', '/en/student/fees');
  await expect(main(page).getByRole('heading', { level: 1 })).toHaveText('My fees');
  await expect(main(page).getByText('Payments you started yourself')).toHaveCount(0);
});

test('the figures of the dashboard lead to the records they count', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_jahangir' });
  await openReady(page, '/en/finance');
  const { body } = await answerOf<{ overdueMinor: number }>(page, '/finance/overview');
  expect(body.overdueMinor).toBeGreaterThan(0);
  const link = main(page)
    .getByRole('link', { name: /Overdue/ })
    .first();
  await expect(link).toContainText(money(body.overdueMinor));
  await link.click();
  await expect(page).toHaveURL(/\/finance\/(dues|invoices)/);
  await expect(main(page).getByText(money(body.overdueMinor)).first()).toBeVisible();
});

test('a receipt is bilingual', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_shirin' });
  await openReady(page, fees);
  const [first] = (await family(page)).receipts;
  await openReady(page, `/bn/guardian/children/${tahmid}/fees/receipts/${first!.id}`);
  await expect(main(page).getByRole('heading', { name: 'টাকার রসিদ' })).toBeVisible();
  await expect(main(page).getByText(first!.number)).toBeVisible();
});
