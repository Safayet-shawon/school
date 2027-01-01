import { expect } from 'vitest';
import type {
  FamilyFees,
  Invoice,
  JournalPage,
  LedgerAccountList,
  Payment,
  PaymentProvider,
} from '@/api/types';
import { readDataset } from '@/mocks/data/store';
import type { Dataset } from '@/mocks/data/types';
import type { Caller } from './mock-api';
import { guardian, post, principal } from './phase-03';
import { get } from './phase-03';
import { key, ok } from './phase-06';
import { testBrowser } from './mock-api';

export { key, ok };

/** Accounts officer: does the daily work and decides about nothing. */
export const jahangir = { account: 'usr_jahangir' };
export const head = principal;
export const shirin = guardian;
export const tahmid = 'std_rajarbag_tahmid';
export const sibling = 'std_rajarbag_s001';
export const stranger = 'std_rajarbag_s002';

export const records = (slug = 'rajarbag'): Dataset => readDataset(testBrowser, slug);

export const accountOf = (studentId = tahmid, caller: Caller = jahangir): Promise<FamilyFees> =>
  ok(get(`/finance/students/${studentId}`, caller));
export const childFees = (studentId = tahmid, caller: Caller = shirin): Promise<FamilyFees> =>
  ok(get(`/me/children/${studentId}/fees`, caller));
export const invoiceOf = (id: string): Promise<Invoice> =>
  ok(get(`/finance/invoices/${id}`, jahangir));
export const ledger = (): Promise<LedgerAccountList> => ok(get('/finance/accounts', jahangir));
export const journalsFor = async (source: string): Promise<JournalPage['items']> =>
  ((await ok(get(`/finance/journals?source=${source}&pageSize=100`, jahangir))) as JournalPage)
    .items;

/** The invoices of a student that still ask for something, the oldest first. */
export async function openInvoices(studentId = tahmid) {
  const { invoices } = await accountOf(studentId);
  return invoices.filter((row) => row.dueMinor > row.pendingMinor).reverse();
}

export const collection = (invoiceIds: string[], amountMinor: number, more: object = {}) => ({
  studentId: tahmid,
  invoiceIds,
  amountMinor,
  method: 'cash',
  payerName: '',
  note: '',
  submissionKey: key(),
  ...more,
});
export const collect = (invoiceIds: string[], amountMinor: number, more: object = {}) =>
  post('/finance/payments', collection(invoiceIds, amountMinor, more), jahangir);

/** One command with the version somebody just read. */
export const step = (path: string, version: number, more: object = {}, caller: Caller = jahangir) =>
  post(path, { version, submissionKey: key(), ...more }, caller);

export const startOnline = (
  invoiceIds: string[],
  amountMinor: number,
  provider: PaymentProvider = 'bkash',
  caller: Caller = shirin,
  studentId = tahmid,
) =>
  post(
    `/me/children/${studentId}/payments`,
    { invoiceIds, amountMinor, provider, submissionKey: key() },
    caller,
  );
export const submitOnline = (payment: Payment, scenario: string, caller: Caller = shirin) =>
  step(
    `/me/children/${payment.student.id}/payments/${payment.id}/submission`,
    payment.version,
    { scenario },
    caller,
  );

/** What must hold after every request, whatever it did: one story in every record. */
export async function booksAgree() {
  const data = records();
  const { accounts, debitMinor, creditMinor } = await ledger();
  expect(debitMinor).toBe(creditMinor);
  for (const journal of data.journals) {
    const sides = journal.lines.reduce((sum, row) => sum + row.debitMinor - row.creditMinor, 0);
    expect(sides, journal.number).toBe(0);
  }
  const totals = await ok(get('/finance/invoices', jahangir));
  const receivable = accounts.find((row) => row.code === '1100')!;
  expect(receivable.balanceMinor).toBe(totals.totals.dueMinor);
  expect(totals.totals.billedMinor).toBe(totals.totals.paidMinor + totals.totals.dueMinor);
  const payments = await ok(get('/finance/payments', jahangir));
  expect(payments.totals.netMinor).toBe(totals.totals.paidMinor);
  // Every confirmed payment has one receipt and one entry, and nothing else has either.
  const confirmed = data.payments.filter((row) => row.status === 'confirmed');
  expect(data.payments.filter((row) => row.receipt)).toHaveLength(confirmed.length);
  expect(
    data.journals
      .filter((row) => row.source === 'payment')
      .map((row) => row.sourceId)
      .sort(),
  ).toEqual(confirmed.map((row) => row.id).sort());
  expect(new Set(confirmed.map((row) => row.receipt!.number)).size).toBe(confirmed.length);
}

/** Runs something that has to be refused, and proves that no record changed. */
export async function changesNothing<T>(run: () => Promise<T>) {
  const before = JSON.stringify(records());
  const answer = await run();
  expect(JSON.stringify(records())).toBe(before);
  return answer;
}
