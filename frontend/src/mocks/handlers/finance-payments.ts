import { http, HttpResponse } from 'msw';
import type {
  CollectionInput,
  LocalizedText,
  MockScenario,
  OnlinePaymentInput,
  Payment,
  ProviderCallback,
} from '@/api/types';
import { formatMinor } from '@/platform/finance/money';
import { clock } from '../clock';
import { audit } from '../data/audit';
import {
  booksOf,
  confirmPayment,
  failPayment,
  paymentBy,
  startPayment,
  type Doing,
} from '../data/finance';
import { paymentsMatching, paymentTotals } from '../data/finance-lists';
import type { PaymentRow } from '../data/finance-types';
import { providerActor } from '../data/names';
import {
  deskOf,
  feesOf,
  newestPayment,
  paymentStatus,
  paymentView,
  receiptView,
} from '../data/finance-views';
import { askProvider, handOver, receive } from '../data/provider';
import { guardiansOf } from '../data/registers';
import { studentOfMember } from '../data/students';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import {
  fieldsProblem,
  missing,
  nextId,
  openPublic,
  paginate,
  problem,
  queryOf,
  url,
  type Context,
} from '../http';
import * as shape from '../rules/shape';
import { conflict } from './exam-commands';
import { amount, monthFilter, nameOf } from './finance-billing';
import { change, creation, doing, reading } from './finance-commands';
import { forbidden, holdsRole, linksInForce } from './own-records';

export const methods = ['cash', 'bkash', 'nagad', 'bank'] as const;
export const providers = ['bkash', 'nagad', 'bank'] as const;
const scenarios = ['success', 'failure', 'timeout', 'duplicate', 'mismatch'] as const;

/** Notes about money go to the office or to a family. Nothing leaves this demo. */
export function tellAboutMoney(
  data: Dataset,
  title: LocalizedText,
  to: Dataset['notifications'][number]['to'],
  target: Dataset['notifications'][number]['target'],
) {
  data.notifications.unshift({
    id: nextId(data, 'ntf'),
    kind: 'finance',
    title,
    at: clock.now,
    target,
    to,
  });
}

/** Why these invoices cannot take this payment now, or null when they can. */
function paymentProblem(
  data: Dataset,
  studentId: string,
  { invoiceIds, amountMinor }: { invoiceIds: string[]; amountMinor: number },
) {
  if (invoiceIds.length === 0) return fieldsProblem({ invoiceIds: 'nothing_chosen' });
  const books = booksOf(data);
  const chosen = invoiceIds.map((id) => books.get(id));
  if (!chosen.every((book) => book && book.row.studentId === studentId && !book.row.cancelled)) {
    return fieldsProblem({ invoiceIds: 'unknown' });
  }
  const free = chosen.reduce((sum, book) => sum + book!.freeMinor, 0);
  if (amountMinor <= free) return null;
  return chosen.some((book) => book!.pendingMinor > 0)
    ? conflict('amountMinor', 'in_progress')
    : conflict('amountMinor', 'above_due');
}

/**
 * Tells every guardian of one student. The note belongs to the child as well as to the guardian,
 * so it goes away together with the link: each reading of the notifications asks for it again.
 */
export function tellGuardians(data: Dataset, studentId: string, title: LocalizedText) {
  for (const guardianId of guardiansOf(data, studentId)) {
    tellAboutMoney(data, title, { childId: studentId, guardianId }, 'children');
  }
}

/** Writes the history and tells the family, once, when a payment came to its end. */
function finished(data: Dataset, actor: Pick<Context['session'], 'user'>, row: PaymentRow) {
  audit(data, actor, {
    action: 'status_changed',
    resource: 'payment',
    resourceId: row.id,
    resourceName: nameOf(data, row.studentId, row.reference),
    changes: [
      { field: 'status', before: null, after: { en: row.status, bn: row.status } },
      ...(row.receipt
        ? [
            {
              field: 'receipt',
              before: null,
              after: { en: row.receipt.number, bn: row.receipt.number },
            },
          ]
        : []),
    ],
  });
  if (row.status !== 'confirmed') return;
  const money = (language: 'en' | 'bn') => formatMinor(row.amountMinor, language);
  tellGuardians(data, row.studentId, {
    en: `Payment received: ${money('en')}. Receipt ${row.receipt!.number}`,
    bn: `${money('bn')} পাওয়া গেছে। রসিদ ${row.receipt!.number}`,
  });
}

/** The provider has no account at this school, so its answer is written down under its own name. */
const provider = { user: { id: providerActor, name: { en: '', bn: '' } } };

/** Gives a payment to the provider and takes in whatever it reports straight away. */
function submit(
  data: Dataset,
  actor: Pick<Context['session'], 'user'>,
  row: PaymentRow,
  scenario: MockScenario,
  by: Doing,
) {
  for (const claim of handOver(data, row, scenario, by.at)) receive(data, row.method, claim, by);
  if (row.status === 'confirmed' || row.status === 'failed') finished(data, actor, row);
}

/* ----------------------------------------- Steps shared by desk and family */

type Finder = (
  data: Dataset,
  context: Context,
  params: Record<string, string>,
) => PaymentRow | undefined;

/** The office reaches every payment here. A family reaches only what it started itself. */
const steps = (
  path: string,
  permission: 'finance.collect' | null,
  allowed: ((context: Context) => Response | null) | undefined,
  find: Finder,
  view: (data: Dataset, row: PaymentRow) => Payment,
) => [
  change<{ version: number; submissionKey: string; scenario: MockScenario }, PaymentRow>({
    path: `${path}/submission`,
    permission,
    allowed,
    shape: {
      version: shape.version,
      submissionKey: shape.submissionKey,
      scenario: shape.oneOf(scenarios),
    },
    find,
    refusal: ({ row }) => (row.status === 'initiated' ? null : { fields: { status: 'state' } }),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) =>
      submit(data, context.session, row, body.scenario, doing(context, clock.now)),
    view: ({ data, row }) => view(data, row),
  }),
  change<{ version: number; submissionKey: string }, PaymentRow>({
    path: `${path}/check`,
    permission,
    allowed,
    shape: { version: shape.version, submissionKey: shape.submissionKey },
    find,
    refusal: ({ row }) => (row.status === 'pending' ? null : { fields: { status: 'state' } }),
    versionOf: (row) => row.version,
    run: ({ context, data, row }) => {
      askProvider(data, row, doing(context, clock.now));
      if (row.status !== 'pending') finished(data, context.session, row);
    },
    view: ({ data, row }) => view(data, row),
  }),
  change<{ version: number; submissionKey: string }, PaymentRow>({
    path: `${path}/cancellation`,
    permission,
    allowed,
    shape: { version: shape.version, submissionKey: shape.submissionKey },
    find,
    // Once the provider has it, only the provider can say how it ended.
    refusal: ({ row }) => (row.status === 'initiated' ? null : { fields: { status: 'state' } }),
    versionOf: (row) => row.version,
    run: ({ context, data, row }) => {
      failPayment(row, 'cancelled', clock.now);
      finished(data, context.session, row);
    },
    view: ({ data, row }) => view(data, row),
  }),
];

const officeView = (data: Dataset, row: PaymentRow) => paymentView(deskOf(data), row);
const familyView = (data: Dataset, row: PaymentRow) => ({ ...officeView(data, row), note: '' });

const guardianOnly = (context: Context) => (holdsRole(context, 'guardian') ? null : forbidden());
const linkTo = (data: Dataset, context: Context, studentId: string) =>
  linksInForce(data, context).find((row) => row.studentId === studentId);

const childPayment: Finder = (data, context, { studentId, paymentId }) => {
  const row = linkTo(data, context, studentId!) && paymentBy(data, paymentId!);
  return row?.studentId === studentId && row?.startedById === context.session.user.id
    ? row
    : undefined;
};

export const financePaymentHandlers = [
  reading('/finance/payments', 'finance.view', (context, request) => {
    const wrong =
      filtersOf(
        request,
        {
          status: ['initiated', 'pending', 'confirmed', 'failed', 'refunded'],
          method: methods,
          channel: ['desk', 'online'],
        },
        ['from', 'to'],
      ) ?? monthFilter(request);
    if (wrong) return wrong;
    const data = context.read();
    const desk = deskOf(data);
    const query = queryOf(request);
    const rows = context.empty ? [] : paymentsMatching(desk, query);
    const { items, pageInfo } = paginate(rows, request);
    return {
      items: items.map((row) => paymentView(desk, row)),
      pageInfo,
      totals: paymentTotals(data, rows, query.get('categoryId')),
    };
  }),

  creation<CollectionInput, PaymentRow>({
    path: '/finance/payments',
    permission: 'finance.collect',
    shape: {
      studentId: shape.id,
      invoiceIds: shape.list(shape.id, { most: 50, tooMany: 'too_many', unique: true }),
      amountMinor: amount,
      method: shape.oneOf(methods),
      payerName: shape.words(120),
      note: shape.words(500),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => paymentBy(data, id),
    create: ({ context, data, body }) => {
      if (!data.students.some((row) => row.id === body.studentId)) {
        return fieldsProblem({ studentId: 'unknown' });
      }
      const wrong = paymentProblem(data, body.studentId, body);
      if (wrong) return wrong;
      const by = doing(context, clock.now);
      const { studentId, invoiceIds, amountMinor, method, payerName, note } = body;
      const row = startPayment(
        data,
        { studentId, invoiceIds, amountMinor, method, payerName, note, channel: 'desk' },
        by,
      )!;
      // The cashier holds the notes. Every other way of paying waits for its provider.
      if (method === 'cash') {
        confirmPayment(data, row, by);
        finished(data, context.session, row);
      } else {
        audit(data, context.session, {
          action: 'created',
          resource: 'payment',
          resourceId: row.id,
          resourceName: nameOf(data, studentId, row.reference),
        });
      }
      return row;
    },
    view: ({ data, row }) => officeView(data, row),
  }),

  reading('/finance/payments/:paymentId', 'finance.view', (context, _, { paymentId }) => {
    const data = context.read();
    const row = paymentBy(data, paymentId!);
    return row ? officeView(data, row) : missing();
  }),

  ...steps(
    '/finance/payments/:paymentId',
    'finance.collect',
    undefined,
    (data, _, { paymentId }) => paymentBy(data, paymentId!),
    officeView,
  ),

  reading('/finance/receipts', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, {}, ['from', 'to']);
    if (wrong) return wrong;
    const desk = deskOf(context.read());
    const rows = context.empty
      ? []
      : paymentsMatching(desk, queryOf(request)).filter((row) => row.receipt);
    const { items, pageInfo } = paginate(rows.sort(newestPayment), request);
    return { items: items.map((row) => receiptView(desk, row)), pageInfo };
  }),

  reading('/finance/receipts/:receiptId', 'finance.view', (context, _, { receiptId }) => {
    const data = context.read();
    const row = data.payments.find((item) => item.receipt?.id === receiptId);
    return row ? receiptView(deskOf(data), row) : missing();
  }),

  /* -------------------------------------------------------------- Families */

  reading('/me/fees', null, (context) => {
    if (!holdsRole(context, 'student')) return forbidden();
    const data = context.read();
    const student = studentOfMember(data, context.session.membership!.id);
    if (!student) return missing();
    return feesOf(visible(context, data), student.id, { kind: 'student' });
  }),

  reading('/me/children/:studentId/fees', null, (context, _, { studentId }) => {
    if (!holdsRole(context, 'guardian')) return forbidden();
    const data = context.read();
    if (!linkTo(data, context, studentId!)) return missing();
    const { id: userId } = context.session.user;
    return feesOf(visible(context, data), studentId!, { kind: 'guardian', userId });
  }),

  creation<OnlinePaymentInput, PaymentRow>({
    path: '/me/children/:studentId/payments',
    permission: null,
    allowed: guardianOnly,
    shape: {
      invoiceIds: shape.list(shape.id, { most: 50, tooMany: 'too_many', unique: true }),
      amountMinor: amount,
      provider: shape.oneOf(providers),
      submissionKey: shape.submissionKey,
    },
    find: (data, context, id, { studentId }) =>
      childPayment(data, context, { studentId: studentId!, paymentId: id }),
    create: ({ context, data, body, params }) => {
      const studentId = params.studentId!;
      if (!linkTo(data, context, studentId)) return missing();
      const wrong = paymentProblem(data, studentId, body);
      if (wrong) return wrong;
      const row = startPayment(
        data,
        {
          studentId,
          invoiceIds: body.invoiceIds,
          amountMinor: body.amountMinor,
          method: body.provider,
          channel: 'online',
          payerName: context.session.user.name.en,
          note: '',
        },
        doing(context, clock.now),
      )!;
      audit(data, context.session, {
        action: 'created',
        resource: 'payment',
        resourceId: row.id,
        resourceName: nameOf(data, studentId, row.reference),
      });
      return row;
    },
    view: ({ data, row }) => familyView(data, row),
  }),

  reading('/me/children/:studentId/payments/:paymentId', null, (context, _, params) => {
    if (!holdsRole(context, 'guardian')) return forbidden();
    const data = context.read();
    const row = childPayment(data, context, params);
    return row ? familyView(data, row) : missing();
  }),

  ...steps(
    '/me/children/:studentId/payments/:paymentId',
    null,
    guardianOnly,
    childPayment,
    familyView,
  ),

  /* -------------------------------------------------------------- Provider */

  http.post(url('/payment-callbacks/:provider'), async (info) => {
    const context = await openPublic(info);
    if (context instanceof Response) return context;
    if (!providers.some((item) => item === info.params.provider)) return missing();
    const claim = await shape.bodyAs<ProviderCallback>(info.request, {
      eventId: shape.submissionKey,
      transactionId: shape.id,
      paymentReference: shape.id,
      status: shape.oneOf(['succeeded', 'failed']),
      amountMinor: shape.whole(0, 100_000_000_000),
    });
    if (claim instanceof Response) return claim;
    return context.change((data) => {
      const row = data.payments.find((item) => item.transactionId === claim.transactionId);
      const before = row && paymentStatus(data, row);
      const outcome = receive(data, String(info.params.provider), claim, {
        at: clock.now,
        byId: provider.user.id,
      });
      // One answer for a wrong amount, a wrong state and an invented transaction.
      if (!outcome) {
        return problem(409, 'conflict', 'The provider does not know this transaction', {
          transactionId: 'not_verified',
        });
      }
      if (row && before !== paymentStatus(data, row)) finished(data, provider, row);
      return HttpResponse.json({ outcome });
    });
  }),
];

/** The demo switch "nothing here yet" takes the records away and keeps the person. */
const visible = (context: Context, data: Dataset): Dataset =>
  context.empty ? { ...data, invoices: [], payments: [], adjustments: [], refunds: [] } : data;
