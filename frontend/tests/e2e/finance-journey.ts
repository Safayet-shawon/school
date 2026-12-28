import { expect, type Page } from '@playwright/test';
import { formatMinor } from '../../src/platform/finance/money';
import { choose, dialog, main, openAs } from './discipline-journey';
import { answerOf } from './helpers';

export const tahmid = 'std_rajarbag_tahmid';
export const fees = `/en/guardian/children/${tahmid}/fees`;
export const money = (minor: number) => formatMinor(minor, 'en');

interface Invoice {
  id: string;
  number: string;
  status: string;
  billedMinor: number;
  paidMinor: number;
  pendingMinor: number;
  dueMinor: number;
}
interface Payment {
  id: string;
  status: string;
  receiptId: string | null;
  receiptNumber: string | null;
  amountMinor: number;
}
export interface Family {
  dueMinor: number;
  paidMinor: number;
  invoices: Invoice[];
  payments: Payment[];
  receipts: { id: string; number: string; amountMinor: number; refundedMinor: number }[];
}
interface Books {
  debitMinor: number;
  creditMinor: number;
  accounts: { code: string; balanceMinor: number }[];
}

export const family = async (page: Page) =>
  (await answerOf<Family>(page, `/me/children/${tahmid}/fees`)).body;
export const invoice = async (page: Page, id: string) =>
  (await answerOf<Invoice>(page, `/finance/invoices/${id}`)).body;
export const lastPart = (page: Page) => new URL(page.url()).pathname.split('/').at(-1)!;

/** The books balance, and what families still owe is the same number in every record. */
export async function booksAgree(page: Page) {
  const { body: books } = await answerOf<Books>(page, '/finance/accounts');
  expect(books.debitMinor).toBe(books.creditMinor);
  const { body } = await answerOf<{ totals: { dueMinor: number } }>(page, '/finance/invoices');
  expect(books.accounts.find(({ code }) => code === '1100')!.balanceMinor).toBe(
    body.totals.dueMinor,
  );
}

/** Presses a step of the office and confirms it, with a reason where one is wanted. */
export async function confirmStep(page: Page, name: string | RegExp, reason?: string) {
  await main(page).getByRole('button', { name }).first().click();
  const question = dialog(page).or(page.getByRole('alertdialog'));
  await expect(question).toBeVisible();
  if (reason) await question.getByRole('textbox').fill(reason);
  await question.getByRole('button', { name }).last().click();
  await expect(question).toBeHidden();
}

export async function issueInvoice(page: Page) {
  await openAs(page, 'usr_jahangir', `/en/finance/invoices/new?studentId=${tahmid}`);
  const form = main(page);
  await choose(page, 'Fee', 'Computer and laboratory');
  await form.getByLabel('Amount in taka').fill('500.50');
  await form.getByLabel('Due on').fill('2026-12-01');
  await form.getByRole('button', { name: 'Issue invoice' }).click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText(money(50_050));
  await question.getByRole('button', { name: 'Issue invoice' }).click();
  await expect(page).toHaveURL(/\/finance\/invoices\/(?!new)[^/?]+$/, { timeout: 40_000 });
  return lastPart(page);
}

/** Chooses only one invoice on the page where a guardian pays, and starts the payment. */
export async function startPayment(page: Page, only: { number: string }, taka?: string) {
  const form = main(page);
  await expect(form.getByText('Simulation, no real money moves')).toBeVisible();
  while ((await form.getByRole('checkbox', { checked: true }).count()) > 0) {
    await form.getByRole('checkbox', { checked: true }).first().click();
  }
  await form.locator('li', { hasText: only.number }).getByRole('checkbox').click();
  if (taka) await form.getByLabel('Amount in taka').fill(taka);
  await form.getByRole('button', { name: /^Continue with/ }).click();
  await expect(page).toHaveURL(/\/fees\/pay\/[^/]+$/);
  return lastPart(page);
}

export async function providerAnswers(page: Page, how: string) {
  await main(page).getByRole('radio', { name: how }).click();
  await main(page).getByRole('button', { name: 'Send to the simulated provider' }).click();
}

/**
 * One fee from the invoice to the history of the family: issued by the office, started and
 * confirmed by the guardian, with its receipt, and found again in the ledger.
 */
export async function wholeJourney(page: Page) {
  page.setDefaultTimeout(20_000);
  const id = await issueInvoice(page);
  const issued = await invoice(page, id);
  expect(issued).toMatchObject({ status: 'unpaid', dueMinor: 50_050 });
  await booksAgree(page);

  await openAs(page, 'usr_shirin', fees);
  await main(page)
    .getByRole('button', { name: /Computer and laboratory.*1 Dec 2026/ })
    .click();
  await expect(main(page).getByText(issued.number)).toBeVisible();
  const before = await family(page);
  await openAs(page, 'usr_shirin', `${fees}/pay`);
  const paymentId = await startPayment(page, issued);

  // Coming back to the page changes nothing: only the provider's own answer counts.
  await page.reload();
  let now = await family(page);
  expect(now.paidMinor).toBe(before.paidMinor);
  expect(now.invoices.find((row) => row.id === id)).toMatchObject({
    status: 'unpaid',
    pendingMinor: 50_050,
  });
  await providerAnswers(page, 'No answer in time');
  await expect(main(page).getByText('Waiting for the provider').first()).toBeVisible();
  now = await family(page);
  expect(now.paidMinor).toBe(before.paidMinor);
  expect(now.receipts).toHaveLength(before.receipts.length);

  await main(page).getByRole('button', { name: 'Check again' }).click();
  await expect(main(page).getByText('Payment confirmed', { exact: true })).toBeVisible();
  now = await family(page);
  expect(now.paidMinor).toBe(before.paidMinor + 50_050);
  expect(now.invoices.find((row) => row.id === id)).toMatchObject({
    status: 'paid',
    dueMinor: 0,
  });
  const payment = now.payments.find((row) => row.id === paymentId)!;
  await main(page).getByRole('link', { name: 'Open receipt' }).click();
  await expect(main(page).getByRole('heading', { name: 'Money receipt' })).toBeVisible();
  await expect(main(page).getByText(payment.receiptNumber!)).toBeVisible();
  await expect(main(page).getByText('Simulated payment')).toBeVisible();

  // The history of the family has it, and so has the student's own page.
  await openAs(page, 'usr_shirin', fees);
  await expect(main(page).getByText(payment.receiptNumber!)).toBeVisible();
  await openAs(page, 'usr_tahmid', '/en/student/fees');
  await expect(main(page).getByText(payment.receiptNumber!)).toBeVisible();
  await expect(main(page).getByRole('link', { name: 'Pay online' })).toHaveCount(0);

  // One entry in the ledger, on both sides, and one receipt at the office.
  await openAs(page, 'usr_jahangir', '/en/finance/ledger');
  const { body } = await answerOf<{ items: { sourceId: string }[] }>(
    page,
    '/finance/journals?source=payment&pageSize=100',
  );
  expect(body.items.filter((row) => row.sourceId === paymentId)).toHaveLength(1);
  await booksAgree(page);
  return paymentId;
}
