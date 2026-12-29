import type { FinanceOverview } from '@/api/types';
import { sumOf } from '@/platform/finance/money';
import { today } from '../clock';
import { invoiceBy, type InvoiceBook } from './finance';
import type { PaymentRow } from './finance-types';
import {
  dueOf,
  lineOf,
  newestInvoice,
  newestPayment,
  overdueOf,
  paymentStatus,
  paymentView,
  sitsIn,
  type Desk,
} from './finance-views';
import { resultOf } from './ledger';
import type { Dataset } from './types';

/**
 * The filters of every list, report and total. The overview counts with the very functions the
 * lists behind it use, so a number and the list it opens cannot disagree.
 */
export type Query = Pick<URLSearchParams, 'get'>;

const holds = (words: readonly string[], q: string | null) => {
  const wanted = q?.trim().toLowerCase();
  return !wanted || words.some((word) => word.toLowerCase().includes(wanted));
};

export const aboutStudent = (
  desk: Desk,
  studentId: string,
  q: string | null,
  more: string[] = [],
) => {
  if (!q?.trim()) return true;
  const { name, institutionalId } = desk.student(studentId);
  return holds([name.en, name.bn, institutionalId, ...more], q);
};

/** Invoices without a search word or a state: what belongs to a part of the school and a time. */
export function invoicesIn(desk: Desk, query: Query): InvoiceBook[] {
  const yearId = query.get('yearId');
  const month = query.get('month');
  const categoryId = query.get('categoryId');
  const studentId = query.get('studentId');
  const place = { campusId: query.get('campusId'), classId: query.get('classId') };
  return [...desk.books.values()].filter(
    ({ row }) =>
      (!yearId || row.yearId === yearId) &&
      (!month || row.issuedOn.startsWith(month)) &&
      (!categoryId || row.lines.some((line) => line.categoryId === categoryId)) &&
      (!studentId || row.studentId === studentId) &&
      sitsIn(desk.data, row, place),
  );
}

export function invoicesMatching(desk: Desk, query: Query) {
  const status = query.get('status');
  return invoicesIn(desk, query)
    .filter(
      (book) =>
        (!status || (status === 'open' ? book.dueMinor > 0 : book.status === status)) &&
        aboutStudent(desk, book.row.studentId, query.get('q'), [book.row.number]),
    )
    .sort(newestInvoice);
}

/** One category of an invoice, when only that is asked about. Otherwise the whole of it. */
export function shareOf(book: InvoiceBook, categoryId: string | null) {
  if (!categoryId) return book;
  const lines = book.lines.filter((line) => line.categoryId === categoryId);
  const billedMinor = sumOf(lines, (line) => line.amountMinor - line.adjustedMinor);
  const paidMinor = sumOf(lines, (line) => line.paidMinor);
  return {
    ...book,
    billedMinor,
    paidMinor,
    dueMinor: book.row.cancelled ? 0 : billedMinor - paidMinor,
  };
}

export function invoiceTotals(books: readonly InvoiceBook[], categoryId: string | null) {
  const shares = books
    .filter((book) => !book.row.cancelled)
    .map((book) => shareOf(book, categoryId));
  return {
    count: books.length,
    billedMinor: sumOf(shares, (book) => book.billedMinor),
    paidMinor: sumOf(shares, (book) => book.paidMinor),
    dueMinor: dueOf(shares),
    overdueMinor: overdueOf(shares),
  };
}

const dayOf = (row: PaymentRow) => (row.confirmedAt ?? row.startedAt).slice(0, 10);
const partsMatch = (data: Dataset, row: Pick<PaymentRow, 'parts'>, categoryId: string | null) =>
  sumOf(
    categoryId
      ? row.parts.filter((part) => lineOf(data, part)?.categoryId === categoryId)
      : row.parts,
    (part) => part.amountMinor,
  );

export function paymentsMatching(desk: Desk, query: Query) {
  const { data } = desk;
  const get = (key: string) => query.get(key);
  const yearId = get('yearId');
  const year = yearId ? data.years.find((row) => row.id === yearId) : null;
  const from = get('from');
  const to = get('to');
  const month = get('month');
  const categoryId = get('categoryId');
  const place = { campusId: get('campusId'), classId: get('classId') };
  return data.payments
    .filter((row) => {
      const day = dayOf(row);
      return (
        (!year || (day >= year.startsOn && day <= year.endsOn)) &&
        (!month || day.startsWith(month)) &&
        (!from || day >= from) &&
        (!to || day <= to) &&
        (!get('status') || paymentStatus(data, row) === get('status')) &&
        (!get('method') || row.method === get('method')) &&
        (!get('channel') || row.channel === get('channel')) &&
        (!get('studentId') || row.studentId === get('studentId')) &&
        (!categoryId || partsMatch(data, row, categoryId) > 0) &&
        sitsIn(data, invoiceBy(data, row.parts[0]!.invoiceId)!, place) &&
        aboutStudent(desk, row.studentId, get('q'), [
          row.reference,
          row.receipt?.number ?? '',
          row.transactionId ?? '',
        ])
      );
    })
    .sort(newestPayment);
}

export function paymentTotals(
  data: Dataset,
  rows: readonly PaymentRow[],
  categoryId: string | null,
) {
  const confirmed = rows.filter((row) => row.status === 'confirmed');
  const ids = new Set(confirmed.map((row) => row.id));
  const confirmedMinor = sumOf(confirmed, (row) => partsMatch(data, row, categoryId));
  const refundedMinor = sumOf(
    data.refunds.filter((row) => ids.has(row.paymentId)),
    (row) => partsMatch(data, row, categoryId),
  );
  return {
    count: rows.length,
    confirmedMinor,
    refundedMinor,
    netMinor: confirmedMinor - refundedMinor,
  };
}

const daysOf = (month: string) => ({ from: `${month}-01`, to: `${month}-31` });

/** The months of a year up to the present one. */
export function monthsOf(data: Dataset, yearId: string | null) {
  const year =
    data.years.find((row) => row.id === yearId) ??
    data.years.find((row) => row.status === 'active') ??
    data.years[0]!;
  const months: string[] = [];
  const last = [year.endsOn.slice(0, 7), today().slice(0, 7)].sort()[0]!;
  for (let month = year.startsOn.slice(0, 7); month <= last;) {
    months.push(month);
    const [y, m] = month.split('-').map(Number) as [number, number];
    month = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  return { year, months };
}

export function overviewOf(desk: Desk, query: Query, payrollIncluded: boolean): FinanceOverview {
  const { data } = desk;
  const categoryId = query.get('categoryId');
  const month = query.get('month');
  const whole = !categoryId && !query.get('campusId') && !query.get('classId');
  const invoices = invoicesIn(desk, query);
  const totals = invoiceTotals(invoices, categoryId);
  const payments = paymentsMatching(desk, query);
  const collected = paymentTotals(data, payments, categoryId);
  // "Today" and the trend keep the place and the category, but not the chosen time.
  const anyTime: Query = {
    get: (key) => (key === 'yearId' || key === 'month' ? null : query.get(key)),
  };
  const all = paymentsMatching(desk, anyTime).filter((row) => row.status === 'confirmed');
  const now = all.filter((row) => dayOf(row) === today());
  const cash = now.filter((row) => row.method === 'cash');
  const { year, months } = monthsOf(data, query.get('yearId'));
  const span = month ? daysOf(month) : { from: year.startsOn, to: year.endsOn };
  const result = resultOf(data, span.from, span.to);
  const amount = (rows: readonly PaymentRow[]) =>
    sumOf(rows, (row) => partsMatch(data, row, categoryId));
  const waiting = data.concessions.filter((row) => row.status === 'requested');
  const kinds = (kind: string) => waiting.filter((row) => row.kind === kind).length;
  const open = (books: readonly InvoiceBook[], late: boolean) =>
    books.filter((book) => (late ? book.status === 'overdue' : book.dueMinor > 0)).length;
  return {
    collectedMinor: collected.netMinor,
    refundedMinor: collected.refundedMinor,
    billedMinor: totals.billedMinor,
    outstandingMinor: totals.dueMinor,
    outstandingCount: open(invoices, false),
    overdueMinor: totals.overdueMinor,
    overdueCount: open(invoices, true),
    today: {
      on: today(),
      cashMinor: amount(cash),
      onlineMinor: amount(now.filter((row) => row.method !== 'cash')),
      receipts: now.length,
    },
    ledger: whole
      ? {
          incomeMinor: result.incomeMinor,
          expenseMinor: result.expenseMinor,
          netMinor: result.netMinor,
          payrollIncluded,
        }
      : null,
    months: months.map((key) => {
      const { from, to } = daysOf(key);
      const books = whole ? resultOf(data, from, to) : null;
      const rows = all.filter((row) => dayOf(row).startsWith(key));
      return {
        month: key,
        collectedMinor: paymentTotals(data, rows, categoryId).netMinor,
        incomeMinor: books?.incomeMinor ?? null,
        expenseMinor: books?.expenseMinor ?? null,
      };
    }),
    pending: {
      discounts: kinds('discount'),
      scholarships: kinds('scholarship'),
      corrections: kinds('correction'),
      refunds: data.refunds.filter((row) => row.status === 'requested').length,
      refundsToPay: data.refunds.filter((row) => row.status === 'approved').length,
      exceptions: data.financeExceptions.filter((row) => !row.resolvedAt).length,
    },
    recent: payments.slice(0, 6).map((row) => paymentView(desk, row)),
  };
}

/** What a day brought in, and what went back that day. */
export function dayTotals(data: Dataset, on: string) {
  const rows = data.payments
    .filter((row) => row.status === 'confirmed' && row.confirmedAt!.startsWith(on))
    .sort(newestPayment);
  const refundedMinor = sumOf(
    data.refunds.filter((row) => row.paidAt?.startsWith(on)),
    (row) => row.amountMinor,
  );
  return { rows, refundedMinor };
}
