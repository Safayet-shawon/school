import type {
  BillingPeriod,
  BillingPeriodInput,
  InvoiceBatchPlan,
  InvoiceStatus,
  LocalizedText,
  PaymentChannel,
  PaymentMethod,
} from '@/api/types';
import { percentOf, sumOf } from '@/platform/finance/money';
import { allocate, fill, invoiceStatus } from '@/platform/finance/rules';
import { today } from '../clock';
import type {
  AdjustmentRow,
  ConcessionRow,
  InvoiceLineRow,
  InvoiceRow,
  PartRow,
  PaymentRow,
  RefundRow,
} from './finance-types';
import { accountOf, codes, credit, debit, moneyAccountOf, nextDocument, post } from './ledger';
import { plain } from './names';
import { sectionOf } from './students';
import type { Dataset, EnrollmentRow } from './types';

/** Who did something and when. Seeds use days of the past, requests the present moment. */
export interface Doing {
  at: string;
  byId: string;
}

/* ---------------------------------------------------------------- Periods */

const months = {
  en: 'January February March April May June July August September October November December'.split(
    ' ',
  ),
  bn: 'জানুয়ারি ফেব্রুয়ারি মার্চ এপ্রিল মে জুন জুলাই আগস্ট সেপ্টেম্বর অক্টোবর নভেম্বর ডিসেম্বর'.split(' '),
};
const bangla = (value: string) => value.replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!);

export function periodName(data: Dataset, period: BillingPeriodInput, yearId: string) {
  if (period.month) {
    const [year, month] = period.month.split('-') as [string, string];
    return {
      en: `${months.en[Number(month) - 1]} ${year}`,
      bn: `${months.bn[Number(month) - 1]} ${bangla(year)}`,
    };
  }
  const year = data.years.find((row) => row.id === yearId)?.name ?? plain('—');
  const term = data.terms.find((row) => row.id === period.termId)?.name;
  return term ? { en: `${term.en}, ${year.en}`, bn: `${term.bn}, ${year.bn}` } : year;
}

export const periodView = (data: Dataset, row: InvoiceRow): BillingPeriod => ({
  ...row.period,
  name: periodName(data, row.period, row.yearId),
});

/** What a charge is for. Two invoices that are not cancelled never share one for a student. */
export function chargeKey(
  data: Dataset,
  yearId: string,
  period: BillingPeriodInput,
  line: Pick<InvoiceLineRow, 'categoryId' | 'note'>,
) {
  const kind = data.feeCategories.find((row) => row.id === line.categoryId)?.kind;
  // Two different things in "other", such as an ID card and a trip, are two charges.
  const thing = kind === 'other' ? line.note.trim().toLowerCase() : '';
  return [yearId, period.month ?? period.termId ?? 'once', line.categoryId, thing].join('|');
}

export const chargesOf = (data: Dataset, studentId: string) =>
  new Set(
    data.invoices
      .filter((row) => row.studentId === studentId && !row.cancelled)
      .flatMap((row) => row.lines.map((line) => chargeKey(data, row.yearId, row.period, line))),
  );

/* ------------------------------------------------------------------ Books */

interface LineBook {
  id: string;
  categoryId: string;
  amountMinor: number;
  adjustedMinor: number;
  paidMinor: number;
  pendingMinor: number;
  freeMinor: number;
}

export interface InvoiceBook {
  row: InvoiceRow;
  lines: LineBook[];
  grossMinor: number;
  adjustedMinor: number;
  billedMinor: number;
  paidMinor: number;
  dueMinor: number;
  pendingMinor: number;
  freeMinor: number;
  status: InvoiceStatus;
}

export const isHeld = (row: PaymentRow) => row.status === 'initiated' || row.status === 'pending';

/**
 * What became of every invoice, from the payments, refunds and adjustments that name it. Every
 * screen, list, total and check starts here, so none of them can tell a different story.
 */
export function booksOf(data: Dataset): Map<string, InvoiceBook> {
  const sums = new Map<string, { adjusted: number; paid: number; pending: number }>();
  const at = (invoiceId: string, lineId: string) => {
    const key = `${invoiceId}|${lineId}`;
    let sum = sums.get(key);
    if (!sum) sums.set(key, (sum = { adjusted: 0, paid: 0, pending: 0 }));
    return sum;
  };
  for (const row of data.adjustments) {
    if (!row.reversedAt) at(row.invoiceId, row.lineId).adjusted += row.amountMinor;
  }
  for (const payment of data.payments) {
    const held = isHeld(payment);
    if (!held && payment.status !== 'confirmed') continue;
    for (const part of payment.parts) {
      at(part.invoiceId, part.lineId)[held ? 'pending' : 'paid'] += part.amountMinor;
    }
  }
  for (const refund of data.refunds) {
    for (const part of refund.parts) at(part.invoiceId, part.lineId).paid -= part.amountMinor;
  }
  const day = today();
  return new Map(
    data.invoices.map((row) => {
      const lines = row.lines.map(({ id, categoryId, amountMinor }) => {
        const { adjusted, paid, pending } = sums.get(`${row.id}|${id}`) ?? {
          adjusted: 0,
          paid: 0,
          pending: 0,
        };
        return {
          id,
          categoryId,
          amountMinor,
          adjustedMinor: adjusted,
          paidMinor: paid,
          pendingMinor: pending,
          freeMinor: row.cancelled ? 0 : amountMinor - adjusted - paid - pending,
        };
      });
      const grossMinor = sumOf(lines, (line) => line.amountMinor);
      const adjustedMinor = sumOf(lines, (line) => line.adjustedMinor);
      const billedMinor = grossMinor - adjustedMinor;
      const paidMinor = sumOf(lines, (line) => line.paidMinor);
      const dueMinor = row.cancelled ? 0 : billedMinor - paidMinor;
      const cancelled = row.cancelled !== null;
      return [
        row.id,
        {
          row,
          lines,
          grossMinor,
          adjustedMinor,
          billedMinor,
          paidMinor,
          dueMinor,
          pendingMinor: sumOf(lines, (line) => line.pendingMinor),
          freeMinor: sumOf(lines, (line) => line.freeMinor),
          status: invoiceStatus({ cancelled, dueOn: row.dueOn, paidMinor, dueMinor }, day),
        },
      ];
    }),
  );
}

/** The same for one student, when only their account matters. */
export function booksOfStudent(data: Dataset, studentId: string) {
  const invoices = data.invoices.filter((row) => row.studentId === studentId);
  const ids = new Set(invoices.map((row) => row.id));
  return booksOf({
    ...data,
    invoices,
    payments: data.payments.filter((row) => row.studentId === studentId),
    adjustments: data.adjustments.filter((row) => ids.has(row.invoiceId)),
  });
}

export const invoiceBy = (data: Dataset, id: string) => data.invoices.find((row) => row.id === id);
export const paymentBy = (data: Dataset, id: string) => data.payments.find((row) => row.id === id);

/** The class somebody sat in during a year, which is what an invoice of that year was for. */
export const enrollmentIn = (data: Dataset, studentId: string, yearId: string) =>
  data.enrollments.find(
    (row) => row.studentId === studentId && sectionOf(data, row)?.yearId === yearId,
  );

/* ---------------------------------------------------------------- Invoices */

const categoryIncome = (data: Dataset, categoryId: string) =>
  data.feeCategories.find((row) => row.id === categoryId)!.incomeAccountId;

interface NewInvoice {
  studentId: string;
  yearId: string;
  period: BillingPeriodInput;
  lines: { categoryId: string; amountMinor: number; note: string }[];
  dueOn: string;
}

export function addInvoice(data: Dataset, input: NewInvoice, { at, byId }: Doing): InvoiceRow {
  const { id, number } = nextDocument(data, 'INV', at);
  const row: InvoiceRow = {
    id,
    version: 1,
    number,
    studentId: input.studentId,
    yearId: input.yearId,
    period: input.period,
    lines: input.lines.map(({ categoryId, amountMinor, note }, index) => ({
      id: `${id}_${index + 1}`,
      categoryId,
      amountMinor,
      note: note.trim(),
    })),
    issuedOn: at.slice(0, 10),
    dueOn: input.dueOn,
    byId,
    cancelled: null,
  };
  data.invoices.push(row);
  return row;
}

/** One entry for everything issued together: families owe it, and it is earned by category. */
export function postInvoices(
  data: Dataset,
  sourceId: string,
  rows: readonly InvoiceRow[],
  { at, byId }: Doing,
) {
  const lines = rows.flatMap((row) => row.lines);
  const one = rows.length === 1 ? rows[0]! : null;
  return post(data, {
    source: 'invoice',
    sourceId,
    on: at.slice(0, 10),
    at,
    byId,
    narration: one
      ? { en: `Invoice ${one.number}`, bn: `ইনভয়েস ${one.number}` }
      : {
          en: `${rows.length} invoices, ${periodName(data, rows[0]!.period, rows[0]!.yearId).en}`,
          bn: `${bangla(String(rows.length))}টি ইনভয়েস, ${periodName(data, rows[0]!.period, rows[0]!.yearId).bn}`,
        },
    lines: [
      debit(
        accountOf(data, codes.receivable).id,
        sumOf(lines, (line) => line.amountMinor),
      ),
      ...lines.map((line) => credit(categoryIncome(data, line.categoryId), line.amountMinor)),
    ],
  });
}

/** Gives up what an invoice asks for. Only one that nothing was paid on, and nothing is on its way. */
export function cancelInvoice(
  data: Dataset,
  book: InvoiceBook,
  { at, byId, reason }: Doing & { reason: string },
) {
  const { row } = book;
  post(data, {
    source: 'invoice_cancellation',
    sourceId: row.id,
    on: at.slice(0, 10),
    at,
    byId,
    narration: {
      en: `Cancelled invoice ${row.number}`,
      bn: `বাতিল ইনভয়েস ${row.number}`,
    },
    lines: [
      ...row.lines.map((line) => debit(categoryIncome(data, line.categoryId), line.amountMinor)),
      credit(accountOf(data, codes.receivable).id, book.billedMinor),
      credit(accountOf(data, codes.concessions).id, book.adjustedMinor),
    ],
  });
  row.cancelled = { at, byId, reason };
  row.version += 1;
}

/* ------------------------------------------------------------- Concessions */

/** Lowers lines of an invoice and writes the ledger entry. The billed amounts stay as they were. */
function adjust(
  data: Dataset,
  parts: readonly PartRow[],
  about: Pick<AdjustmentRow, 'kind' | 'concessionId' | 'refundId' | 'reason'>,
  at: string,
) {
  const used = parts.filter((part) => part.amountMinor > 0);
  for (const part of used) {
    data.adjustments.push({
      id: nextDocument(data, 'ADJ', at).id,
      ...part,
      ...about,
      at,
      reversedAt: null,
    });
    invoiceBy(data, part.invoiceId)!.version += 1;
  }
  return sumOf(used, (part) => part.amountMinor);
}

function postConcession(
  data: Dataset,
  sourceId: string,
  amount: number,
  narration: LocalizedText,
  { at, byId }: Doing,
) {
  if (amount === 0) return;
  post(data, {
    source: 'concession',
    sourceId,
    on: at.slice(0, 10),
    at,
    byId,
    narration,
    lines: [
      debit(accountOf(data, codes.concessions).id, amount),
      credit(accountOf(data, codes.receivable).id, amount),
    ],
  });
}

const concessionName = (row: ConcessionRow, number?: string): LocalizedText => ({
  en: `${row.kind === 'scholarship' ? 'Scholarship' : 'Discount'} ${row.reference}${number ? `, invoice ${number}` : ''}`,
  bn: `${row.kind === 'scholarship' ? 'বৃত্তি' : 'ছাড়'} ${row.reference}${number ? `, ইনভয়েস ${number}` : ''}`,
});

const worth = (row: ConcessionRow, amount: number) =>
  row.percent === null ? Math.min(row.amountMinor!, amount) : percentOf(amount, row.percent);

/** What a concession for one invoice comes to. It is asked for the whole, not line by line. */
export const invoiceConcession = (
  row: Pick<ConcessionRow, 'percent' | 'amountMinor'>,
  book: InvoiceBook,
) => (row.percent === null ? row.amountMinor! : percentOf(book.grossMinor, row.percent));

/** Applies an approved concession of one invoice, or of a category to what is still untouched. */
export function applyConcession(data: Dataset, row: ConcessionRow, doing: Doing) {
  const books = booksOf(data);
  const about = { kind: row.kind, concessionId: row.id, refundId: null, reason: row.reason };
  let total = 0;
  if (row.scope === 'invoice') {
    const book = books.get(row.invoiceId!)!;
    const amounts = fill(
      invoiceConcession(row, book),
      book.lines.map((line) => line.freeMinor),
    );
    total = adjust(
      data,
      book.lines.map((line, index) => ({
        invoiceId: book.row.id,
        lineId: line.id,
        amountMinor: amounts[index]!,
      })),
      about,
      doing.at,
    );
  } else {
    for (const book of books.values()) {
      const { studentId, yearId, cancelled } = book.row;
      if (studentId !== row.studentId || yearId !== row.yearId || cancelled) continue;
      // A line somebody has begun to pay stays as the family knows it.
      const untouched = book.lines.filter(
        (line) =>
          line.categoryId === row.categoryId && line.paidMinor === 0 && line.pendingMinor === 0,
      );
      total += adjust(data, partsOfConcession(row, book.row.id, untouched), about, doing.at);
    }
  }
  postConcession(data, row.id, total, concessionName(row), doing);
  return total;
}

const partsOfConcession = (
  row: ConcessionRow,
  invoiceId: string,
  lines: readonly Pick<LineBook, 'id' | 'amountMinor' | 'freeMinor'>[],
): PartRow[] =>
  lines.map((line) => ({
    invoiceId,
    lineId: line.id,
    amountMinor: Math.min(worth(row, line.amountMinor), line.freeMinor),
  }));

export const standingConcessions = (data: Dataset, studentId: string, yearId: string) =>
  data.concessions.filter(
    (row) =>
      row.studentId === studentId &&
      row.yearId === yearId &&
      row.scope === 'category' &&
      row.status === 'approved',
  );

/** Lowers a new invoice by what was approved for the whole year. */
export function applyStanding(data: Dataset, invoice: InvoiceRow, doing: Doing) {
  let total = 0;
  for (const row of standingConcessions(data, invoice.studentId, invoice.yearId)) {
    const book = booksOfStudent(data, invoice.studentId).get(invoice.id)!;
    const lines = book.lines.filter((line) => line.categoryId === row.categoryId);
    const amount = adjust(
      data,
      partsOfConcession(row, invoice.id, lines),
      { kind: row.kind, concessionId: row.id, refundId: null, reason: row.reason },
      doing.at,
    );
    postConcession(
      data,
      `${row.id}|${invoice.id}`,
      amount,
      concessionName(row, invoice.number),
      doing,
    );
    total += amount;
  }
  return total;
}

export function reverseConcession(data: Dataset, row: ConcessionRow, { at, byId }: Doing) {
  const rows = data.adjustments.filter(
    (item) =>
      item.concessionId === row.id &&
      !item.reversedAt &&
      !invoiceBy(data, item.invoiceId)!.cancelled,
  );
  const total = sumOf(rows, (item) => item.amountMinor);
  for (const item of rows) {
    item.reversedAt = at;
    invoiceBy(data, item.invoiceId)!.version += 1;
  }
  if (total > 0) {
    post(data, {
      source: 'concession_reversal',
      sourceId: row.id,
      on: at.slice(0, 10),
      at,
      byId,
      narration: {
        en: `Taken back: ${concessionName(row).en}`,
        bn: `ফিরিয়ে নেওয়া: ${concessionName(row).bn}`,
      },
      lines: [
        debit(accountOf(data, codes.receivable).id, total),
        credit(accountOf(data, codes.concessions).id, total),
      ],
    });
  }
  row.status = 'reversed';
  row.version += 1;
}

/* ----------------------------------------------------------------- Batches */

export interface BatchLine {
  studentId: string;
  lines: { categoryId: string; amountMinor: number; note: string }[];
  adjustedMinor: number;
}

/** Works out what a batch would issue. The preview and the batch itself both ask here. */
export function planBatch(data: Dataset, input: InvoiceBatchPlan) {
  const { yearId, classIds, sectionId, categoryIds, period } = input;
  const seats = data.enrollments.filter((row) => {
    const section = sectionOf(data, row);
    return (
      section?.yearId === yearId &&
      classIds.includes(section.classId) &&
      (!sectionId || section.id === sectionId) &&
      row.closedAs === null &&
      data.students.find((student) => student.id === row.studentId)?.status === 'active'
    );
  });
  const ready: BatchLine[] = [];
  const skipped: {
    studentId: string;
    reason: 'already_billed' | 'no_structure' | 'not_applicable';
  }[] = [];
  for (const seat of seats) {
    const items = itemsFor(data, seat).filter(
      (item) => item.schedule === period.schedule && categoryIds.includes(item.categoryId),
    );
    const fitting = items.filter((item) => concerns(data, seat, item.categoryId));
    const billed = chargesOf(data, seat.studentId);
    const lines = fitting
      .map(({ categoryId, amountMinor }) => ({ categoryId, amountMinor, note: '' }))
      .filter((line) => !billed.has(chargeKey(data, yearId, period, line)));
    if (lines.length === 0) {
      const reason =
        items.length === 0
          ? ('no_structure' as const)
          : fitting.length === 0
            ? ('not_applicable' as const)
            : ('already_billed' as const);
      skipped.push({ studentId: seat.studentId, reason });
      continue;
    }
    const standing = standingConcessions(data, seat.studentId, yearId);
    const adjustedMinor = sumOf(lines, (line) => {
      let free = line.amountMinor;
      for (const row of standing.filter((item) => item.categoryId === line.categoryId)) {
        free -= Math.min(worth(row, line.amountMinor), free);
      }
      return line.amountMinor - free;
    });
    ready.push({ studentId: seat.studentId, lines, adjustedMinor });
  }
  return { ready, skipped };
}

/** The active fees of the class, campus and group somebody sits in. */
function itemsFor(data: Dataset, seat: EnrollmentRow) {
  const section = sectionOf(data, seat);
  return data.feeStructures
    .filter(
      (row) =>
        row.status === 'active' &&
        row.yearId === section.yearId &&
        row.classId === section.classId &&
        (row.campusId === null || row.campusId === section.campusId) &&
        (row.groupId === null || row.groupId === section.groupId),
    )
    .flatMap((row) => row.items);
}

/** An admission fee is for the first year at this school only. */
function concerns(data: Dataset, seat: EnrollmentRow, categoryId: string) {
  if (data.feeCategories.find((row) => row.id === categoryId)?.kind !== 'admission') return true;
  return !data.enrollments.some(
    (row) => row.studentId === seat.studentId && row.startsOn < seat.startsOn,
  );
}

export function issueBatch(data: Dataset, input: InvoiceBatchPlan, doing: Doing) {
  const { ready, skipped } = planBatch(data, input);
  const { id } = nextDocument(data, 'BAT', doing.at);
  const rows = ready.map(({ studentId, lines }) =>
    addInvoice(
      data,
      { studentId, lines, yearId: input.yearId, period: input.period, dueOn: input.dueOn },
      doing,
    ),
  );
  if (rows.length > 0) postInvoices(data, id, rows, doing);
  let adjusted = 0;
  for (const row of rows) adjusted += applyStanding(data, row, doing);
  const batch = {
    id,
    created: rows.length,
    skipped: skipped.length,
    billedMinor: sumOf(rows, (row) => sumOf(row.lines, (line) => line.amountMinor)) - adjusted,
    invoiceIds: rows.map((row) => row.id),
  };
  data.invoiceBatches.push(batch);
  return batch;
}

/* ---------------------------------------------------------------- Payments */

interface NewPayment {
  studentId: string;
  invoiceIds: readonly string[];
  amountMinor: number;
  channel: PaymentChannel;
  method: PaymentMethod;
  payerName: string;
  note: string;
}

/** Which part of the amount each line gets, or null when the invoices do not ask for that much. */
export function partsFor(
  books: ReadonlyMap<string, InvoiceBook>,
  invoiceIds: readonly string[],
  amountMinor: number,
): PartRow[] | null {
  const chosen = invoiceIds.map((id) => books.get(id)!);
  const shares = allocate(
    amountMinor,
    chosen.map(({ row, freeMinor }) => ({
      id: row.id,
      number: row.number,
      dueOn: row.dueOn,
      freeMinor,
    })),
  );
  if (!shares) return null;
  return shares.flatMap(({ invoiceId, amountMinor: share }) => {
    const { lines } = books.get(invoiceId)!;
    const amounts = fill(
      share,
      lines.map((line) => line.freeMinor),
    );
    return lines
      .map((line, index) => ({ invoiceId, lineId: line.id, amountMinor: amounts[index]! }))
      .filter((part) => part.amountMinor > 0);
  });
}

export function startPayment(
  data: Dataset,
  { invoiceIds, ...input }: NewPayment,
  { at, byId }: Doing,
): PaymentRow | null {
  const parts = partsFor(booksOfStudent(data, input.studentId), invoiceIds, input.amountMinor);
  if (!parts) return null;
  const { id, number } = nextDocument(data, 'PAY', at);
  const row: PaymentRow = {
    id,
    version: 1,
    reference: number,
    ...input,
    payerName: input.payerName.trim(),
    note: input.note.trim(),
    status: 'initiated',
    parts,
    failure: null,
    startedAt: at,
    startedById: byId,
    confirmedAt: null,
    transactionId: null,
    receipt: null,
    events: [{ at, kind: 'initiated' }],
  };
  data.payments.push(row);
  return row;
}

/**
 * Makes a payment count: state, receipt and ledger entry in one step, and only once. Cash comes
 * here from the cashier. Everything else comes only from a verified answer of the provider.
 */
export function confirmPayment(data: Dataset, row: PaymentRow, { at, byId }: Doing) {
  if (!isHeld(row)) return;
  row.status = 'confirmed';
  row.confirmedAt = at;
  row.version += 1;
  row.events.push({ at, kind: 'confirmed' });
  const books = booksOfStudent(data, row.studentId);
  const invoiceIds = [...new Set(row.parts.map((part) => part.invoiceId))];
  row.receipt = {
    ...nextDocument(data, 'RCT', at),
    dueAfter: Object.fromEntries(invoiceIds.map((id) => [id, books.get(id)!.dueMinor])),
  };
  post(data, {
    source: 'payment',
    sourceId: row.id,
    on: at.slice(0, 10),
    at,
    byId,
    narration: {
      en: `Fees received, receipt ${row.receipt.number}`,
      bn: `ফি গ্রহণ, রসিদ ${row.receipt.number}`,
    },
    lines: [
      debit(moneyAccountOf(data, row.method).id, row.amountMinor),
      credit(accountOf(data, codes.receivable).id, row.amountMinor),
    ],
  });
}

export function failPayment(
  row: PaymentRow,
  failure: NonNullable<PaymentRow['failure']>,
  at: string,
) {
  row.status = 'failed';
  row.failure = failure;
  row.version += 1;
  row.events.push({ at, kind: 'failed' });
}

/* ----------------------------------------------------------------- Refunds */

export const refundedOf = (data: Dataset, paymentId: string) =>
  sumOf(
    data.refunds.filter((row) => row.paymentId === paymentId && row.status === 'paid'),
    (row) => row.amountMinor,
  );

/** What may still be asked back. A request that waits already keeps its part. */
export const refundableOf = (data: Dataset, payment: PaymentRow) =>
  payment.status === 'confirmed'
    ? payment.amountMinor -
      sumOf(
        data.refunds.filter((row) => row.paymentId === payment.id && row.status !== 'rejected'),
        (row) => row.amountMinor,
      )
    : 0;

/** Hands the money back. It comes off the newest due date first, the other way round than it came. */
export function payRefund(data: Dataset, refund: RefundRow, { at, byId }: Doing) {
  const payment = paymentBy(data, refund.paymentId)!;
  const gone = new Map<string, number>();
  for (const row of data.refunds.filter((item) => item.paymentId === payment.id)) {
    for (const part of row.parts) {
      gone.set(part.lineId, (gone.get(part.lineId) ?? 0) + part.amountMinor);
    }
  }
  const back = [...payment.parts].reverse();
  const amounts = fill(
    refund.amountMinor,
    back.map((part) => part.amountMinor - (gone.get(part.lineId) ?? 0)),
  );
  refund.parts = back
    .map((part, index) => ({ ...part, amountMinor: amounts[index]! }))
    .filter((part) => part.amountMinor > 0);
  refund.status = 'paid';
  refund.paidAt = at;
  refund.paidById = byId;
  refund.version += 1;
  payment.version += 1;
  payment.events.push({ at, kind: 'refunded' });
  for (const id of new Set(refund.parts.map((part) => part.invoiceId))) {
    invoiceBy(data, id)!.version += 1;
  }

  // What the provider has not settled yet comes out of its account, the rest out of the bank.
  const transaction = data.providerTransactions.find((row) => row.id === payment.transactionId);
  if (transaction && !transaction.settlementId) transaction.refundedMinor += refund.amountMinor;
  const from = transaction?.settlementId
    ? accountOf(data, codes.bank)
    : moneyAccountOf(data, payment.method);
  const receivable = accountOf(data, codes.receivable).id;
  post(data, {
    source: 'refund',
    sourceId: refund.id,
    on: at.slice(0, 10),
    at,
    byId,
    narration: {
      en: `Refund ${refund.reference} of receipt ${payment.receipt!.number}`,
      bn: `রসিদ ${payment.receipt!.number}-এর ফেরত ${refund.reference}`,
    },
    lines: [debit(receivable, refund.amountMinor), credit(from.id, refund.amountMinor)],
  });
  if (refund.treatment === 'written_off') {
    const amount = adjust(
      data,
      refund.parts,
      { kind: 'refund_write_off', concessionId: null, refundId: refund.id, reason: refund.reason },
      at,
    );
    postConcession(
      data,
      refund.id,
      amount,
      {
        en: `Claim given up with refund ${refund.reference}`,
        bn: `ফেরত ${refund.reference}-এর সঙ্গে দাবি পরিত্যাগ`,
      },
      { at, byId },
    );
  }
}
