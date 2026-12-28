import type { LedgerSource, LocalizedText, PaymentMethod } from '@/api/types';
import type { LedgerPosting } from '@/platform/finance/ledger-boundary';
import { sumOf } from '@/platform/finance/money';
import { isBalanced } from '@/platform/finance/rules';
import type { JournalRow, PostingLine } from './finance-types';
import type { Dataset } from './types';

/** Codes of the accounts the system itself writes to. They are the same at every school. */
export const codes = {
  cash: '1000',
  bank: '1010',
  bkash: '1020',
  nagad: '1021',
  bankClearing: '1022',
  receivable: '1100',
  opening: '3000',
  concessions: '5900',
} as const;

const heldIn: Record<PaymentMethod, string> = {
  cash: codes.cash,
  bkash: codes.bkash,
  nagad: codes.nagad,
  bank: codes.bankClearing,
};

/** "INV-2026-00012". The number and the ID come from one counter, so neither is used twice. */
export function nextDocument(data: Dataset, prefix: string, at: string) {
  const count = (data.financeNumbers[prefix] ?? 0) + 1;
  data.financeNumbers[prefix] = count;
  const digits = String(count).padStart(5, '0');
  return {
    id: `${prefix.toLowerCase()}_${data.institution}_${digits}`,
    number: `${prefix}-${at.slice(0, 4)}-${digits}`,
  };
}

export const accountOf = (data: Dataset, code: string) =>
  data.ledgerAccounts.find((row) => row.code === code)!;
export const moneyAccountOf = (data: Dataset, method: PaymentMethod) =>
  accountOf(data, heldIn[method]);

export const debit = (accountId: string, amount: number): PostingLine => ({
  accountId,
  debitMinor: amount,
  creditMinor: 0,
});
export const credit = (accountId: string, amount: number): PostingLine => ({
  accountId,
  debitMinor: 0,
  creditMinor: amount,
});

/** One line for each account and side, without the empty ones. */
function tidy(lines: readonly PostingLine[]) {
  const tidied: PostingLine[] = [];
  for (const line of lines) {
    if (line.debitMinor + line.creditMinor === 0) continue;
    const same = tidied.find(
      (row) => row.accountId === line.accountId && row.debitMinor > 0 === line.debitMinor > 0,
    );
    if (same) {
      same.debitMinor += line.debitMinor;
      same.creditMinor += line.creditMinor;
    } else tidied.push({ ...line });
  }
  return tidied;
}

interface Posting {
  source: LedgerSource;
  sourceId: string;
  on: string;
  at: string;
  byId: string;
  narration: LocalizedText;
  lines: PostingLine[];
  reversalOfId?: string;
}

/**
 * The only way anything reaches the ledger. What it was written for names the entry, so the same
 * posting twice is still one entry. An entry that does not balance is a mistake of the program
 * and stops the whole request, which then saves nothing.
 */
export function post(data: Dataset, posting: Posting): JournalRow {
  const known = data.journals.find(
    (row) => row.source === posting.source && row.sourceId === posting.sourceId,
  );
  if (known) return known;
  const lines = tidy(posting.lines);
  if (!isBalanced(lines)) throw new Error(`Unbalanced posting for ${posting.sourceId}`);
  const { reversalOfId = null, ...rest } = posting;
  const row: JournalRow = {
    ...nextDocument(data, 'JV', posting.at),
    ...rest,
    lines,
    reversalOfId,
  };
  data.journals.push(row);
  return row;
}

/** The second entry that turns a first one round. The first one stays as it is. */
export const reverse = (
  data: Dataset,
  row: JournalRow,
  { at, byId, reason }: { at: string; byId: string; reason: string },
) =>
  post(data, {
    source: 'reversal',
    sourceId: row.id,
    on: at.slice(0, 10),
    at,
    byId,
    narration: {
      en: `Reversal of ${row.number}: ${reason}`,
      bn: `${row.number}-এর বিপরীত দাখিলা: ${reason}`,
    },
    lines: row.lines.map(({ accountId, debitMinor, creditMinor }) => ({
      accountId,
      debitMinor: creditMinor,
      creditMinor: debitMinor,
    })),
    reversalOfId: row.id,
  });

export const reversalOf = (data: Dataset, id: string) =>
  data.journals.find((row) => row.reversalOfId === id);

/** Where Phase 09 and Phase 10 hand over what they paid. See `platform/finance/ledger-boundary`. */
export const postFromOutside = (
  data: Dataset,
  posting: LedgerPosting,
  { at, byId }: { at: string; byId: string },
) => post(data, { ...posting, at, byId });

/** Debits and credits of every account, up to and including a day. */
export function balancesOf(data: Dataset, { from = '', to = '9999' } = {}) {
  const balances = new Map<string, { debitMinor: number; creditMinor: number }>();
  for (const journal of data.journals) {
    if (journal.on < from || journal.on > to) continue;
    for (const line of journal.lines) {
      const sum = balances.get(line.accountId) ?? { debitMinor: 0, creditMinor: 0 };
      sum.debitMinor += line.debitMinor;
      sum.creditMinor += line.creditMinor;
      balances.set(line.accountId, sum);
    }
  }
  return balances;
}

/** What is in an account today, the way its kind is read: money owned, or income earned. */
export function balanceOf(data: Dataset, accountId: string) {
  const { type } = data.ledgerAccounts.find((row) => row.id === accountId)!;
  const { debitMinor, creditMinor } = balancesOf(data).get(accountId) ?? {
    debitMinor: 0,
    creditMinor: 0,
  };
  return type === 'asset' || type === 'expense'
    ? debitMinor - creditMinor
    : creditMinor - debitMinor;
}

/** Income and expenses between two days, straight from the ledger. */
export function resultOf(data: Dataset, from: string, to: string) {
  const balances = balancesOf(data, { from, to });
  const side = (type: 'income' | 'expense') =>
    data.ledgerAccounts
      .filter((row) => row.type === type && balances.has(row.id))
      .map((row) => {
        const { debitMinor, creditMinor } = balances.get(row.id)!;
        const amount = type === 'income' ? creditMinor - debitMinor : debitMinor - creditMinor;
        return { account: { id: row.id, name: row.name }, code: row.code, amountMinor: amount };
      })
      .sort((a, b) => a.code.localeCompare(b.code));
  const income = side('income');
  const expenses = side('expense');
  const incomeMinor = sumOf(income, (row) => row.amountMinor);
  const expenseMinor = sumOf(expenses, (row) => row.amountMinor);
  return { income, expenses, incomeMinor, expenseMinor, netMinor: incomeMinor - expenseMinor };
}
