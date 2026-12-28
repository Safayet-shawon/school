import type {
  Concession,
  DuesRow,
  FamilyFees,
  FeeCategory,
  FeeStructure,
  FinanceException,
  FinanceStudent,
  Invoice,
  InvoiceSummary,
  JournalEntry,
  LocalizedText,
  MoneyEntry,
  NamedRef,
  Payment,
  Receipt,
  Refund,
  Reminder,
  Session,
  Settlement,
} from '@/api/types';
import { sumOf } from '@/platform/finance/money';
import { clock, today } from '../clock';
import {
  booksOf,
  enrollmentIn,
  invoiceBy,
  paymentBy,
  periodView,
  refundableOf,
  refundedOf,
  type InvoiceBook,
} from './finance';
import type {
  ConcessionRow,
  ExceptionRow,
  FeeCategoryRow,
  FeeStructureRow,
  InvoiceRow,
  JournalRow,
  MoneyEntryRow,
  PaymentRow,
  RefundRow,
  ReminderRow,
  SettlementRow,
} from './finance-types';
import { reversalOf } from './ledger';
import { actorName, plain } from './names';
import { guardiansOf } from './registers';
import {
  campusRef,
  classRef,
  groupRef,
  mainEnrollment,
  memberOf,
  placementOf,
  sectionOf,
  yearRef,
} from './students';
import type { Dataset } from './types';

export type Books = ReadonlyMap<string, InvoiceBook>;

/** Names, sections and totals looked up once for a whole answer. */
export interface Desk {
  data: Dataset;
  books: Books;
  student: (id: string) => FinanceStudent;
}

export function deskOf(data: Dataset): Desk {
  const known = new Map<string, FinanceStudent>();
  return {
    data,
    books: booksOf(data),
    student: (id) => {
      let view = known.get(id);
      if (!view) known.set(id, (view = studentView(data, id)));
      return view;
    },
  };
}

export function studentView(data: Dataset, id: string): FinanceStudent {
  const row = data.students.find((item) => item.id === id)!;
  const member = memberOf(data, row);
  const main = mainEnrollment(data, id);
  return {
    id,
    name: data.people[member.userId]!.name,
    institutionalId: member.institutionalId,
    status: row.status,
    placement: main && placementOf(data, main),
    roll: main?.roll ?? null,
  };
}

const category = (data: Dataset, id: string): NamedRef => ({
  id,
  name: data.feeCategories.find((row) => row.id === id)?.name ?? plain('—'),
});
const account = (data: Dataset, id: string): NamedRef => ({
  id,
  name: data.ledgerAccounts.find((row) => row.id === id)?.name ?? plain('—'),
});
const someone = (data: Dataset, id: string | null) => (id ? actorName(data, id) : null);

/* --------------------------------------------------------------- Fee setup */

export const categoryView = (data: Dataset, row: FeeCategoryRow): FeeCategory => ({
  id: row.id,
  version: row.version,
  name: row.name,
  code: row.code,
  kind: row.kind,
  incomeAccount: account(data, row.incomeAccountId),
  status: row.status,
  uses:
    data.feeStructures.filter((item) => item.items.some((part) => part.categoryId === row.id))
      .length +
    data.invoices.filter((item) => item.lines.some((line) => line.categoryId === row.id)).length,
});

const times = { monthly: 12, term: 3, once: 1 } as const;

export function structureView(data: Dataset, row: FeeStructureRow): FeeStructure {
  const terms = data.terms.filter(
    (item) => item.yearId === row.yearId && item.status === 'active',
  ).length;
  return {
    id: row.id,
    version: row.version,
    name: row.name,
    year: yearRef(data, row.yearId),
    class: classRef(data, row.classId),
    campus: row.campusId ? campusRef(data, row.campusId) : null,
    group: groupRef(data, row.groupId),
    status: row.status,
    items: row.items.map((item) => ({
      category: category(data, item.categoryId),
      kind: data.feeCategories.find((one) => one.id === item.categoryId)!.kind,
      amountMinor: item.amountMinor,
      schedule: item.schedule,
      dueDay: item.dueDay,
    })),
    yearlyMinor: sumOf(
      row.items,
      (item) => item.amountMinor * (item.schedule === 'term' ? terms : times[item.schedule]),
    ),
    students: data.enrollments.filter((seat) => {
      const section = sectionOf(data, seat);
      return (
        seat.closedAs === null &&
        section?.yearId === row.yearId &&
        section.classId === row.classId &&
        (row.campusId === null || row.campusId === section.campusId) &&
        (row.groupId === null || row.groupId === section.groupId)
      );
    }).length,
  };
}

/* ---------------------------------------------------------------- Invoices */

export function invoiceSummary(desk: Desk, book: InvoiceBook): InvoiceSummary {
  const { data } = desk;
  const { row, grossMinor, adjustedMinor, billedMinor, paidMinor, dueMinor, pendingMinor } = book;
  return {
    id: row.id,
    version: row.version,
    number: row.number,
    student: desk.student(row.studentId),
    year: yearRef(data, row.yearId),
    period: periodView(data, row),
    categories: row.lines.map((line) => category(data, line.categoryId)),
    issuedOn: row.issuedOn,
    dueOn: row.dueOn,
    status: book.status,
    grossMinor,
    adjustedMinor,
    billedMinor,
    paidMinor,
    dueMinor,
    pendingMinor,
  };
}

const partsOn = (row: { parts: PaymentRow['parts'] }, invoiceId: string) =>
  sumOf(
    row.parts.filter((part) => part.invoiceId === invoiceId),
    (part) => part.amountMinor,
  );

const refundsOf = (data: Dataset, paymentId: string) =>
  data.refunds.filter((row) => row.paymentId === paymentId && row.status === 'paid');

export function invoiceView(desk: Desk, book: InvoiceBook): Invoice {
  const { data } = desk;
  const { row } = book;
  return {
    ...invoiceSummary(desk, book),
    lines: row.lines.map((line, index) => ({
      id: line.id,
      category: category(data, line.categoryId),
      kind: data.feeCategories.find((item) => item.id === line.categoryId)!.kind,
      note: line.note,
      amountMinor: line.amountMinor,
      adjustedMinor: book.lines[index]!.adjustedMinor,
      paidMinor: book.lines[index]!.paidMinor,
    })),
    adjustments: data.adjustments
      .filter((item) => item.invoiceId === row.id)
      .map(({ id, kind, amountMinor, reason, at, reversedAt }) => ({
        id,
        kind,
        amountMinor,
        reason,
        at,
        reversed: reversedAt !== null,
      })),
    payments: data.payments
      .filter((item) => item.receipt && item.parts.some((part) => part.invoiceId === row.id))
      .map((item) => ({
        paymentId: item.id,
        receiptId: item.receipt!.id,
        receiptNumber: item.receipt!.number,
        method: item.method,
        at: item.confirmedAt!,
        amountMinor: partsOn(item, row.id),
        refundedMinor: sumOf(refundsOf(data, item.id), (refund) => partsOn(refund, row.id)),
      })),
    issuedBy: actorName(data, row.byId),
    cancelledReason: row.cancelled?.reason ?? null,
  };
}

/* ---------------------------------------------------------------- Payments */

const online: LocalizedText = { en: 'Online, by the family', bn: 'অনলাইনে, পরিবার থেকে' };

export const paymentStatus = (data: Dataset, row: PaymentRow): Payment['status'] =>
  row.status === 'confirmed' && refundedOf(data, row.id) === row.amountMinor
    ? 'refunded'
    : row.status;

const invoicesIn = (row: PaymentRow) => [...new Set(row.parts.map((part) => part.invoiceId))];

export function paymentView(desk: Desk, row: PaymentRow): Payment {
  const { data } = desk;
  const refunds = refundsOf(data, row.id);
  return {
    id: row.id,
    version: row.version,
    reference: row.reference,
    student: desk.student(row.studentId),
    channel: row.channel,
    method: row.method,
    status: paymentStatus(data, row),
    amountMinor: row.amountMinor,
    refundedMinor: sumOf(refunds, (refund) => refund.amountMinor),
    refundableMinor: refundableOf(data, row),
    failure: row.failure,
    startedAt: row.startedAt,
    confirmedAt: row.confirmedAt,
    payerName: row.payerName,
    note: row.note,
    providerReference: row.transactionId,
    receiptId: row.receipt?.id ?? null,
    receiptNumber: row.receipt?.number ?? null,
    collectedBy: row.channel === 'online' ? online : actorName(data, row.startedById),
    simulated: row.method !== 'cash',
    allocations: invoicesIn(row).map((invoiceId) => {
      const invoice = invoiceBy(data, invoiceId)!;
      return {
        invoiceId,
        invoiceNumber: invoice.number,
        period: periodView(data, invoice),
        amountMinor: partsOn(row, invoiceId),
        refundedMinor: sumOf(refunds, (refund) => partsOn(refund, invoiceId)),
      };
    }),
    events: row.events,
  };
}

export function receiptView(desk: Desk, row: PaymentRow): Receipt {
  const { data } = desk;
  const payment = paymentView(desk, row);
  return {
    id: row.receipt!.id,
    number: row.receipt!.number,
    paymentId: row.id,
    paymentReference: row.reference,
    student: payment.student,
    method: row.method,
    channel: row.channel,
    providerReference: row.transactionId,
    issuedAt: row.confirmedAt!,
    payerName: row.payerName,
    collectedBy: payment.collectedBy,
    amountMinor: row.amountMinor,
    refundedMinor: payment.refundedMinor,
    lines: payment.allocations.map(({ invoiceId, invoiceNumber, period, amountMinor }) => ({
      invoiceId,
      invoiceNumber,
      period,
      categories: [
        ...new Set(
          row.parts
            .filter((part) => part.invoiceId === invoiceId)
            .map((part) => lineOf(data, part)!.categoryId),
        ),
      ].map((id) => category(data, id)),
      amountMinor,
      dueAfterMinor: row.receipt!.dueAfter[invoiceId]!,
    })),
    simulated: payment.simulated,
  };
}

export const lineOf = (data: Dataset, part: { invoiceId: string; lineId: string }) =>
  invoiceBy(data, part.invoiceId)!.lines.find((line) => line.id === part.lineId);

/* --------------------------------------------------------------- Decisions */

const decided = (data: Dataset, row: ConcessionRow | RefundRow, session: Session) => ({
  requestedBy: actorName(data, row.requestedById),
  requestedAt: row.requestedAt,
  decidedBy: someone(data, row.decidedById),
  decidedAt: row.decidedAt,
  decisionNote: row.decisionNote,
  own: row.requestedById === session.user.id,
});

export const concessionView = (desk: Desk, row: ConcessionRow, session: Session): Concession => ({
  id: row.id,
  version: row.version,
  reference: row.reference,
  kind: row.kind,
  status: row.status,
  scope: row.scope,
  student: desk.student(row.studentId),
  invoiceId: row.invoiceId,
  invoiceNumber: row.invoiceId ? invoiceBy(desk.data, row.invoiceId)!.number : null,
  category: row.categoryId ? category(desk.data, row.categoryId) : null,
  year: row.yearId ? yearRef(desk.data, row.yearId) : null,
  amountMinor: row.amountMinor,
  percent: row.percent,
  appliedMinor: sumOf(
    desk.data.adjustments.filter((item) => item.concessionId === row.id && !item.reversedAt),
    (item) => item.amountMinor,
  ),
  reason: row.reason,
  ...decided(desk.data, row, session),
});

export function refundView(desk: Desk, row: RefundRow, session: Session): Refund {
  const payment = paymentBy(desk.data, row.paymentId)!;
  return {
    id: row.id,
    version: row.version,
    reference: row.reference,
    status: row.status,
    treatment: row.treatment,
    student: desk.student(payment.studentId),
    paymentId: payment.id,
    paymentReference: payment.reference,
    receiptNumber: payment.receipt!.number,
    method: payment.method,
    amountMinor: row.amountMinor,
    reason: row.reason,
    paidAt: row.paidAt,
    paidBy: someone(desk.data, row.paidById),
    ...decided(desk.data, row, session),
  };
}

/* -------------------------------------------------------------------- Dues */

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function agesOf(books: readonly InvoiceBook[]): DuesRow['ages'] {
  const ages = { currentMinor: 0, upTo30Minor: 0, upTo60Minor: 0, olderMinor: 0 };
  for (const { row, dueMinor } of books) {
    const late = daysBetween(row.dueOn, today());
    const age =
      late <= 0
        ? 'currentMinor'
        : late <= 30
          ? 'upTo30Minor'
          : late <= 60
            ? 'upTo60Minor'
            : 'olderMinor';
    ages[age] += dueMinor;
  }
  return ages;
}

export const dueOf = (books: readonly InvoiceBook[]) => sumOf(books, (book) => book.dueMinor);
export const overdueOf = (books: readonly InvoiceBook[]) =>
  dueOf(books.filter((book) => book.status === 'overdue'));

/** One row for each student who still has something to pay on these invoices. */
export function duesOf(desk: Desk, books: readonly InvoiceBook[]): DuesRow[] {
  const byStudent = new Map<string, InvoiceBook[]>();
  for (const book of books) {
    if (book.dueMinor === 0) continue;
    const own = byStudent.get(book.row.studentId);
    if (own) own.push(book);
    else byStudent.set(book.row.studentId, [book]);
  }
  const reminded = new Map<string, ReminderRow[]>();
  for (const row of desk.data.reminders) {
    reminded.set(row.studentId, [...(reminded.get(row.studentId) ?? []), row]);
  }
  return [...byStudent]
    .map(([studentId, own]) => {
      const reminders = reminded.get(studentId) ?? [];
      return {
        student: desk.student(studentId),
        invoices: own.length,
        dueMinor: dueOf(own),
        overdueMinor: overdueOf(own),
        oldestDueOn: own.map((book) => book.row.dueOn).sort()[0]!,
        ages: agesOf(own),
        guardians: guardiansOf(desk.data, studentId).size,
        lastReminderAt: reminders.findLast((row) => row.sentAt)?.sentAt ?? null,
        queued: reminders.some((row) => row.status === 'queued'),
      };
    })
    .sort(
      (a, b) =>
        b.overdueMinor - a.overdueMinor ||
        b.dueMinor - a.dueMinor ||
        a.student.institutionalId.localeCompare(b.student.institutionalId),
    );
}

export const reminderView = (desk: Desk, row: ReminderRow): Reminder => ({
  id: row.id,
  student: desk.student(row.studentId),
  dueMinor: row.dueMinor,
  overdueMinor: row.overdueMinor,
  status: row.status,
  guardians: guardiansOf(desk.data, row.studentId).size,
  queuedAt: row.queuedAt,
  queuedBy: actorName(desk.data, row.queuedById),
  sentAt: row.sentAt,
});

/* ------------------------------------------------------------------- Books */

/** Written by hand or for an entry of income and expense. The others have their own way back. */
export const canReverse = (data: Dataset, row: JournalRow) =>
  (row.source === 'entry' || row.source === 'manual') && !reversalOf(data, row.id);

export const journalView = (data: Dataset, row: JournalRow): JournalEntry => ({
  id: row.id,
  number: row.number,
  on: row.on,
  at: row.at,
  source: row.source,
  sourceId: row.sourceId,
  narration: row.narration,
  lines: row.lines.map((line) => {
    const { code, name } = data.ledgerAccounts.find((item) => item.id === line.accountId)!;
    return { ...line, code, name };
  }),
  totalMinor: sumOf(row.lines, (line) => line.debitMinor),
  reversalOfId: row.reversalOfId,
  reversedById: reversalOf(data, row.id)?.id ?? null,
  reversible: canReverse(data, row),
  createdBy: actorName(data, row.byId),
});

export const entryView = (data: Dataset, row: MoneyEntryRow): MoneyEntry => ({
  id: row.id,
  number: row.number,
  kind: row.kind,
  account: account(data, row.accountId),
  moneyAccount: account(data, row.moneyAccountId),
  amountMinor: row.amountMinor,
  on: row.on,
  reference: row.reference,
  party: row.party,
  note: row.note,
  journalId: row.journalId,
  reversed: reversalOf(data, row.journalId) !== undefined,
  createdBy: actorName(data, row.byId),
  createdAt: row.at,
});

export const settlementView = (data: Dataset, row: SettlementRow): Settlement => ({
  id: row.id,
  number: row.number,
  provider: row.provider,
  at: row.at,
  by: actorName(data, row.byId),
  lines: row.lines,
  statementMinor: sumOf(row.lines, (line) => line.amountMinor),
  matchedMinor: sumOf(
    row.lines.filter((line) => line.result === 'matched'),
    (line) => line.amountMinor,
  ),
  missing: row.missing,
  journalId: row.journalId,
});

/** What can be done about it. A payment is confirmed only when the provider has the same amount. */
export const actionsFor = ({ kind }: ExceptionRow): FinanceException['actions'] =>
  kind === 'missing_confirmation'
    ? ['confirm_payment']
    : kind === 'amount_mismatch'
      ? ['fail_payment']
      : ['note_only'];

export function exceptionView(desk: Desk, row: ExceptionRow): FinanceException {
  const payment = row.paymentId ? paymentBy(desk.data, row.paymentId)! : null;
  return {
    id: row.id,
    version: row.version,
    kind: row.kind,
    status: row.resolvedAt ? 'resolved' : 'open',
    provider: row.provider,
    transactionId: row.transactionId,
    paymentId: row.paymentId,
    paymentReference: payment?.reference ?? null,
    paymentStatus: payment && paymentStatus(desk.data, payment),
    student: payment && desk.student(payment.studentId),
    expectedMinor: row.expectedMinor,
    receivedMinor: row.receivedMinor,
    openedAt: row.openedAt,
    actions: row.resolvedAt ? [] : actionsFor(row),
    action: row.action,
    note: row.note,
    resolvedAt: row.resolvedAt,
    resolvedBy: someone(desk.data, row.resolvedById),
  };
}

/* ------------------------------------------------------------------ Family */

const schoolOffice: LocalizedText = { en: 'School office', bn: 'স্কুল অফিস' };

export const newestInvoice = (a: { row: InvoiceRow }, b: { row: InvoiceRow }) =>
  b.row.issuedOn.localeCompare(a.row.issuedOn) || b.row.number.localeCompare(a.row.number);
export const newestPayment = (a: PaymentRow, b: PaymentRow) =>
  (b.confirmedAt ?? b.startedAt).localeCompare(a.confirmedAt ?? a.startedAt) ||
  b.reference.localeCompare(a.reference);

export function accountSummary(own: readonly InvoiceBook[]) {
  const counted = own.filter((book) => !book.row.cancelled);
  return {
    billedMinor: sumOf(counted, (book) => book.billedMinor),
    paidMinor: sumOf(counted, (book) => book.paidMinor),
    dueMinor: dueOf(counted),
    overdueMinor: overdueOf(counted),
    pendingMinor: sumOf(counted, (book) => book.pendingMinor),
  };
}

/**
 * The one summary of a student's fees. The office reads all of it. A family reads the same
 * amounts without what is only for the office: reasons and notes of the staff, and the names
 * of whoever else paid, because who else is linked to a child can be a sensitive matter.
 */
export function feesOf(
  data: Dataset,
  studentId: string,
  reader: { kind: 'office' } | { kind: 'student' } | { kind: 'guardian'; userId: string },
): FamilyFees {
  const desk = deskOf(data);
  const own = [...desk.books.values()]
    .filter((book) => book.row.studentId === studentId)
    .sort(newestInvoice);
  const payments = data.payments.filter((row) => row.studentId === studentId).sort(newestPayment);
  const office = reader.kind === 'office';
  const mine = (row: PaymentRow) =>
    office || (reader.kind === 'guardian' && row.startedById === reader.userId);
  return {
    student: desk.student(studentId),
    studentId,
    currency: 'BDT',
    asOf: clock.now,
    ...accountSummary(own),
    canPay: reader.kind === 'guardian' && own.some((book) => book.freeMinor > 0),
    invoices: own.map((book) => {
      const view = invoiceView(desk, book);
      return office
        ? view
        : {
            ...view,
            issuedBy: schoolOffice,
            cancelledReason: null,
            adjustments: view.adjustments.map((row) => ({ ...row, reason: '' })),
          };
    }),
    receipts: payments
      .filter((row) => row.receipt)
      .map((row) => {
        const view = receiptView(desk, row);
        return mine(row) ? view : { ...view, payerName: '' };
      }),
    payments: payments
      .filter(mine)
      .map((row) => paymentView(desk, row))
      .map((view) => (office ? view : { ...view, note: '' })),
  };
}

/** Whether an invoice belongs to one part of the school, by the section of its own year. */
export function sitsIn(
  data: Dataset,
  { studentId, yearId }: Pick<InvoiceRow, 'studentId' | 'yearId'>,
  { campusId, classId }: { campusId: string | null; classId: string | null },
) {
  if (!campusId && !classId) return true;
  const seat = enrollmentIn(data, studentId, yearId);
  const section = seat && sectionOf(data, seat);
  return (
    section !== undefined &&
    (!campusId || section.campusId === campusId) &&
    (!classId || section.classId === classId)
  );
}
