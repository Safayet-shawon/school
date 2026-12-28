import type {
  ConcessionInput,
  FinanceDecision,
  FinanceReasonCommand,
  RefundInput,
  ReminderInput,
} from '@/api/types';
import { formatMinor } from '@/platform/finance/money';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import type { Refusal } from '../data/discipline';
import {
  applyConcession,
  booksOf,
  invoiceConcession,
  paymentBy,
  payRefund,
  refundableOf,
  reverseConcession,
} from '../data/finance';
import { aboutStudent, invoicesIn, shareOf } from '../data/finance-lists';
import type { ConcessionRow, RefundRow } from '../data/finance-types';
import {
  agesOf,
  concessionView,
  deskOf,
  dueOf,
  duesOf,
  overdueOf,
  refundView,
  reminderView,
} from '../data/finance-views';
import { balanceOf, moneyAccountOf, nextDocument } from '../data/ledger';
import { guardiansOf } from '../data/registers';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, paginate, queryOf } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { conflict } from './exam-commands';
import { amount, monthFilter, nameOf } from './finance-billing';
import { change, creation, doing, reading } from './finance-commands';
import { tellAboutMoney } from './finance-payments';

const decision = {
  version: shape.version,
  submissionKey: shape.submissionKey,
  decision: shape.oneOf(['approved', 'rejected']),
  note: shape.words(500),
};
const reason = shape.words(500, { required: true });
const byRequest = (a: { requestedAt: string; id: string }, b: typeof a) =>
  b.requestedAt.localeCompare(a.requestedAt) || b.id.localeCompare(a.id);

/** Nobody decides about what they asked for themselves, whatever else they may do. */
const deciding = (
  row: { requestedById: string; status: string },
  userId: string,
): Refusal | null => {
  if (row.requestedById === userId) return { fields: { decision: 'self' } };
  return row.status === 'requested' ? null : { fields: { status: 'state' } };
};
const needsReason = (body: FinanceDecision) =>
  body.decision === 'rejected' && !body.note.trim() ? fieldsProblem({ note: 'required' }) : null;

function decide(row: ConcessionRow | RefundRow, body: FinanceDecision, userId: string) {
  row.status = body.decision;
  row.decidedById = userId;
  row.decidedAt = clock.now;
  row.decisionNote = body.note.trim();
  row.version += 1;
}

/** Tells whoever asked, by reference only. The amounts stay on the page that checks who reads it. */
const tellAsker = (data: Dataset, row: ConcessionRow | RefundRow) =>
  tellAboutMoney(
    data,
    row.status === 'approved'
      ? { en: `Request ${row.reference} was approved`, bn: `আবেদন ${row.reference} অনুমোদিত হয়েছে` }
      : { en: `Request ${row.reference} was refused`, bn: `আবেদন ${row.reference} নাকচ হয়েছে` },
    { userId: row.requestedById },
    'finance_requests',
  );
const tellDeciders = (data: Dataset, reference: string) =>
  tellAboutMoney(
    data,
    {
      en: `Request ${reference} waits for a decision`,
      bn: `আবেদন ${reference} সিদ্ধান্তের অপেক্ষায়`,
    },
    { permission: 'finance.approve' },
    'finance_approvals',
  );

/** What makes a concession impossible now. Asked with the request and again with the decision. */
function concessionProblem(
  data: Dataset,
  input: Omit<ConcessionInput, 'reason' | 'submissionKey'>,
) {
  const fields: Fields = {};
  if (!data.students.some((row) => row.id === input.studentId)) fields.studentId = 'unknown';
  if ((input.amountMinor === null) === (input.percent === null)) fields.amountMinor = 'one_of_two';
  if (input.scope === 'invoice') {
    const book = input.invoiceId ? booksOf(data).get(input.invoiceId) : undefined;
    if (input.categoryId || input.yearId) fields.scope = 'malformed';
    if (!book || book.row.studentId !== input.studentId || book.row.cancelled) {
      fields.invoiceId = 'unknown';
    } else if (!fields.amountMinor && invoiceConcession(input, book) > book.freeMinor) {
      fields[input.percent === null ? 'amountMinor' : 'percent'] = 'above_due';
    }
  } else {
    if (input.invoiceId) fields.scope = 'malformed';
    if (!data.feeCategories.some((row) => row.id === input.categoryId)) {
      fields.categoryId = 'unknown';
    }
    const year = data.years.find((row) => row.id === input.yearId);
    if (year?.status !== 'active' && year?.status !== 'upcoming') fields.yearId = 'unknown';
  }
  return Object.keys(fields).length > 0 ? fields : null;
}

const refundProblem = (data: Dataset, paymentId: string, amountMinor: number) => {
  const payment = paymentBy(data, paymentId);
  if (!payment) return fieldsProblem({ paymentId: 'unknown' });
  if (payment.status !== 'confirmed') return conflict('paymentId', 'not_confirmed');
  return amountMinor > refundableOf(data, payment)
    ? conflict('amountMinor', 'above_refundable')
    : null;
};

/** The students and books a request about dues is about. */
function duesFor(data: Dataset, query: Pick<URLSearchParams, 'get'>) {
  const desk = deskOf(data);
  const category = query.get('categoryId');
  const books = invoicesIn(desk, query)
    .map((book) => shareOf(book, category))
    .filter((book) => book.dueMinor > 0 && aboutStudent(desk, book.row.studentId, query.get('q')));
  const rows = duesOf(desk, books);
  if (query.get('overdue') !== 'true') return { rows, books };
  const late = rows.filter((row) => row.overdueMinor > 0);
  const ids = new Set(late.map((row) => row.student.id));
  return { rows: late, books: books.filter((book) => ids.has(book.row.studentId)) };
}

export function duesAnswer(data: Dataset, query: Pick<URLSearchParams, 'get'>) {
  const { rows, books } = duesFor(data, query);
  return {
    rows,
    totals: {
      students: rows.length,
      dueMinor: dueOf(books),
      overdueMinor: overdueOf(books),
      ages: agesOf(books),
    },
  };
}

export const financeDecisionHandlers = [
  reading('/finance/concessions', 'finance.view', (context, request) => {
    const wrong = filtersOf(
      request,
      {
        status: ['requested', 'approved', 'rejected', 'reversed'],
        kind: ['discount', 'scholarship', 'correction'],
      },
      [],
    );
    if (wrong) return wrong;
    const desk = deskOf(context.read());
    const query = queryOf(request);
    const rows = (context.empty ? [] : desk.data.concessions)
      .filter(
        (row) =>
          (!query.get('status') || row.status === query.get('status')) &&
          (!query.get('kind') || row.kind === query.get('kind')) &&
          (!query.get('studentId') || row.studentId === query.get('studentId')),
      )
      .sort(byRequest);
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => concessionView(desk, row, context.session)), pageInfo };
  }),

  creation<ConcessionInput, ConcessionRow>({
    path: '/finance/concessions',
    permission: 'finance.adjust',
    shape: {
      kind: shape.oneOf(['discount', 'scholarship', 'correction']),
      scope: shape.oneOf(['invoice', 'category']),
      studentId: shape.id,
      invoiceId: shape.nullable(shape.id),
      categoryId: shape.nullable(shape.id),
      yearId: shape.nullable(shape.id),
      amountMinor: shape.nullable(amount),
      percent: shape.nullable(shape.whole(1, 100)),
      reason,
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.concessions.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const wrong = concessionProblem(data, body);
      if (wrong) return fieldsProblem(wrong);
      const { id, number } = nextDocument(data, 'CON', clock.now);
      const row: ConcessionRow = {
        id,
        version: 1,
        reference: number,
        kind: body.kind,
        scope: body.scope,
        status: 'requested',
        studentId: body.studentId,
        invoiceId: body.invoiceId,
        categoryId: body.categoryId,
        yearId: body.yearId,
        amountMinor: body.amountMinor,
        percent: body.percent,
        reason: body.reason.trim(),
        requestedById: context.session.user.id,
        requestedAt: clock.now,
        decidedById: null,
        decidedAt: null,
        decisionNote: '',
      };
      data.concessions.push(row);
      audit(data, context.session, {
        action: 'submitted',
        resource: 'concession',
        resourceId: id,
        resourceName: nameOf(data, row.studentId, number),
        reason: row.reason,
      });
      tellDeciders(data, number);
      return row;
    },
    view: ({ context, data, row }) => concessionView(deskOf(data), row, context.session),
  }),

  change<FinanceDecision, ConcessionRow>({
    path: '/finance/concessions/:concessionId/decision',
    permission: 'finance.approve',
    shape: decision,
    find: (data, _, { concessionId }) => data.concessions.find((row) => row.id === concessionId),
    refusal: ({ context, data, body, row }) => {
      const no = deciding(row, context.session.user.id) ?? needsReason(body);
      if (no || body.decision === 'rejected') return no;
      // Something may have been paid since it was asked for.
      const fields = concessionProblem(data, row);
      return fields && { fields };
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      decide(row, body, context.session.user.id);
      if (body.decision === 'approved') applyConcession(data, row, doing(context, clock.now));
      audit(data, context.session, {
        action: 'decided',
        resource: 'concession',
        resourceId: row.id,
        resourceName: nameOf(data, row.studentId, row.reference),
        changes: [
          { field: 'status', before: null, after: { en: body.decision, bn: body.decision } },
        ],
        reason: body.note,
      });
      tellAsker(data, row);
    },
    view: ({ context, data, row }) => concessionView(deskOf(data), row, context.session),
  }),

  change<FinanceReasonCommand, ConcessionRow>({
    path: '/finance/concessions/:concessionId/reversal',
    permission: 'finance.approve',
    shape: { version: shape.version, submissionKey: shape.submissionKey, reason },
    find: (data, _, { concessionId }) => data.concessions.find((row) => row.id === concessionId),
    refusal: ({ row }) => (row.status === 'approved' ? null : { fields: { status: 'state' } }),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      reverseConcession(data, row, doing(context, clock.now));
      audit(data, context.session, {
        action: 'revoked',
        resource: 'concession',
        resourceId: row.id,
        resourceName: nameOf(data, row.studentId, row.reference),
        reason: body.reason,
      });
    },
    view: ({ context, data, row }) => concessionView(deskOf(data), row, context.session),
  }),

  reading('/finance/refunds', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { status: ['requested', 'approved', 'rejected', 'paid'] }, []);
    if (wrong) return wrong;
    const desk = deskOf(context.read());
    const query = queryOf(request);
    const rows = (context.empty ? [] : desk.data.refunds)
      .filter(
        (row) =>
          (!query.get('status') || row.status === query.get('status')) &&
          (!query.get('studentId') ||
            paymentBy(desk.data, row.paymentId)!.studentId === query.get('studentId')),
      )
      .sort(byRequest);
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => refundView(desk, row, context.session)), pageInfo };
  }),

  creation<RefundInput, RefundRow>({
    path: '/finance/refunds',
    permission: 'finance.adjust',
    shape: {
      paymentId: shape.id,
      amountMinor: amount,
      treatment: shape.oneOf(['due_again', 'written_off']),
      reason,
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.refunds.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const wrong = refundProblem(data, body.paymentId, body.amountMinor);
      if (wrong) return wrong;
      const { id, number } = nextDocument(data, 'REF', clock.now);
      const row: RefundRow = {
        id,
        version: 1,
        reference: number,
        status: 'requested',
        paymentId: body.paymentId,
        treatment: body.treatment,
        amountMinor: body.amountMinor,
        reason: body.reason.trim(),
        requestedById: context.session.user.id,
        requestedAt: clock.now,
        decidedById: null,
        decidedAt: null,
        decisionNote: '',
        paidAt: null,
        paidById: null,
        parts: [],
      };
      data.refunds.push(row);
      audit(data, context.session, {
        action: 'submitted',
        resource: 'refund',
        resourceId: id,
        resourceName: nameOf(data, paymentBy(data, row.paymentId)!.studentId, number),
        reason: row.reason,
      });
      tellDeciders(data, number);
      return row;
    },
    view: ({ context, data, row }) => refundView(deskOf(data), row, context.session),
  }),

  change<FinanceDecision, RefundRow>({
    path: '/finance/refunds/:refundId/decision',
    permission: 'finance.approve',
    shape: decision,
    find: (data, _, { refundId }) => data.refunds.find((row) => row.id === refundId),
    refusal: ({ context, body, row }) =>
      deciding(row, context.session.user.id) ?? needsReason(body),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      decide(row, body, context.session.user.id);
      audit(data, context.session, {
        action: 'decided',
        resource: 'refund',
        resourceId: row.id,
        resourceName: nameOf(data, paymentBy(data, row.paymentId)!.studentId, row.reference),
        changes: [
          { field: 'status', before: null, after: { en: body.decision, bn: body.decision } },
        ],
        reason: body.note,
      });
      tellAsker(data, row);
    },
    view: ({ context, data, row }) => refundView(deskOf(data), row, context.session),
  }),

  change<{ version: number; submissionKey: string }, RefundRow>({
    path: '/finance/refunds/:refundId/payout',
    permission: 'finance.collect',
    shape: { version: shape.version, submissionKey: shape.submissionKey },
    find: (data, _, { refundId }) => data.refunds.find((row) => row.id === refundId),
    refusal: ({ data, row }): Refusal | null => {
      if (row.status !== 'approved') return { fields: { status: 'state' } };
      const { method } = paymentBy(data, row.paymentId)!;
      const held = balanceOf(data, moneyAccountOf(data, method).id);
      // A drawer cannot give out more notes than are in it.
      return method === 'cash' && held < row.amountMinor
        ? { fields: { amountMinor: 'not_enough_money' } }
        : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, row }) => {
      payRefund(data, row, doing(context, clock.now));
      const { studentId } = paymentBy(data, row.paymentId)!;
      audit(data, context.session, {
        action: 'status_changed',
        resource: 'refund',
        resourceId: row.id,
        resourceName: nameOf(data, studentId, row.reference),
        changes: [{ field: 'status', before: null, after: { en: 'paid', bn: 'paid' } }],
      });
      for (const userId of guardiansOf(data, studentId)) {
        tellAboutMoney(
          data,
          {
            en: `Refund paid: ${formatMinor(row.amountMinor, 'en')}, ${row.reference}`,
            bn: `${formatMinor(row.amountMinor, 'bn')} ফেরত দেওয়া হয়েছে, ${row.reference}`,
          },
          { userId },
          'children',
        );
      }
    },
    view: ({ context, data, row }) => refundView(deskOf(data), row, context.session),
  }),

  reading('/finance/dues', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { overdue: ['true', 'false'] }, []) ?? monthFilter(request);
    if (wrong) return wrong;
    const data = context.read();
    const { rows, totals } = duesAnswer(
      context.empty ? { ...data, invoices: [] } : data,
      queryOf(request),
    );
    return { ...paginate(rows, request), totals };
  }),

  reading('/finance/reminders', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { status: ['queued', 'sent'] }, []);
    if (wrong) return wrong;
    const desk = deskOf(context.read());
    const status = queryOf(request).get('status');
    const rows = (context.empty ? [] : desk.data.reminders)
      .filter((row) => !status || row.status === status)
      .reverse();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => reminderView(desk, row)), pageInfo };
  }),

  creation<ReminderInput, { id: string; count: number }>({
    path: '/finance/reminders',
    permission: 'finance.bill',
    shape: {
      studentIds: shape.list(shape.id, { most: 100, tooMany: 'too_many', unique: true }),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => ({
      id,
      count: data.reminders.filter((row) => row.id.startsWith(`${id}_`)).length,
    }),
    create: ({ context, data, body }) => {
      if (body.studentIds.length === 0) return fieldsProblem({ studentIds: 'nothing_chosen' });
      const { rows } = duesFor(data, new URLSearchParams());
      const chosen = body.studentIds.map((id) => rows.find((row) => row.student.id === id));
      if (chosen.some((row) => !row)) return conflict('studentIds', 'nothing_due');
      // Twice in one day helps nobody.
      const fresh = chosen.filter(
        (row) => !row!.queued && !row!.lastReminderAt?.startsWith(today()),
      );
      if (fresh.length === 0) return conflict('studentIds', 'reminded_today');
      const { id } = nextDocument(data, 'REM', clock.now);
      for (const row of fresh) {
        data.reminders.push({
          id: `${id}_${row!.student.id}`,
          studentId: row!.student.id,
          dueMinor: row!.dueMinor,
          overdueMinor: row!.overdueMinor,
          status: 'queued',
          queuedAt: clock.now,
          queuedById: context.session.user.id,
          sentAt: null,
        });
      }
      return { id, count: fresh.length };
    },
    view: ({ row }) => ({ count: row.count }),
  }),

  change<{ submissionKey: string }, { count: number }>({
    path: '/finance/reminders/dispatch',
    permission: 'finance.bill',
    shape: { submissionKey: shape.submissionKey },
    find: () => ({ count: 0 }),
    refusal: ({ data }) =>
      data.reminders.some((row) => row.status === 'queued')
        ? null
        : { fields: { studentIds: 'nothing_queued' } },
    run: ({ context, data, row }) => {
      const { rows } = duesFor(data, new URLSearchParams());
      for (const reminder of data.reminders.filter((item) => item.status === 'queued')) {
        reminder.status = 'sent';
        reminder.sentAt = clock.now;
        const due = rows.find((item) => item.student.id === reminder.studentId);
        // Paid in the meantime: nobody is asked for money they do not owe.
        if (!due) continue;
        reminder.dueMinor = due.dueMinor;
        reminder.overdueMinor = due.overdueMinor;
        row.count += 1;
        for (const userId of guardiansOf(data, reminder.studentId)) {
          tellAboutMoney(
            data,
            {
              en: `Fees due for ${due.student.name.en}: ${formatMinor(due.dueMinor, 'en')}`,
              bn: `${due.student.name.bn}-এর বকেয়া ফি: ${formatMinor(due.dueMinor, 'bn')}`,
            },
            { userId },
            'children',
          );
        }
        audit(data, context.session, {
          action: 'submitted',
          resource: 'fee_reminder',
          resourceId: reminder.id,
          resourceName: nameOf(data, reminder.studentId),
        });
      }
    },
    view: ({ row }) => ({ count: row.count }),
  }),
];
