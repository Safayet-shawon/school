import type {
  FeeCategoryInput,
  FeeStructureInput,
  FeeStructureStatus,
  FinanceOptions,
  InvoiceBatchInput,
  InvoiceBatchPlan,
  InvoiceInput,
  LocalizedText,
} from '@/api/types';
import { http, HttpResponse } from 'msw';
import { addUp, sumOf } from '@/platform/finance/money';
import { clock, today } from '../clock';
import { audit, changesBetween } from '../data/audit';
import type { Refusal } from '../data/discipline';
import {
  addInvoice,
  applyStanding,
  booksOf,
  cancelInvoice,
  chargeKey,
  chargesOf,
  enrollmentIn,
  invoiceBy,
  issueBatch,
  planBatch,
  postInvoices,
} from '../data/finance';
import { invoicesMatching, invoiceTotals, overviewOf } from '../data/finance-lists';
import {
  accountSummary,
  categoryView,
  deskOf,
  feesOf,
  invoiceSummary,
  invoiceView,
  structureView,
  studentView,
} from '../data/finance-views';
import type { FeeStructureRow } from '../data/finance-types';
import { booksFor } from '../data/ledger-access';
import { plain } from '../data/names';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, open, paginate, queryOf, url } from '../http';
import * as shape from '../rules/shape';
import type { Fields } from '../rules/academics';
import { conflict } from './exam-commands';
import { change, creation, doing, reading } from './finance-commands';

export const amount = shape.whole(1, 100_000_000_000);
const schedules = ['monthly', 'term', 'once'] as const;
const month: shape.Check = (value, at, fields) => {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) fields[at] = 'malformed';
};
const period = shape.record({
  schedule: shape.oneOf(schedules),
  month: shape.nullable(month),
  termId: shape.nullable(shape.id),
});

export const monthFilter = (request: Request) => {
  const value = queryOf(request).get('month');
  const fields: Fields = {};
  if (value !== null) month(value, 'month', fields);
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
};

/** The ID and both names of a student, for the history. */
export const nameOf = (data: Dataset, studentId: string, more = ''): LocalizedText => {
  const { name, institutionalId } = studentView(data, studentId);
  const tail = `, ${institutionalId}${more && `, ${more}`}`;
  return { en: name.en + tail, bn: name.bn + tail };
};

/* ---------------------------------------------------------------- Checks */

function yearProblem(data: Dataset, yearId: string) {
  const year = data.years.find((row) => row.id === yearId);
  if (!year) return 'unknown';
  return year.status === 'active' || year.status === 'upcoming' ? null : 'closed';
}

/** A month belongs to monthly fees and lies in the year, a term belongs to term fees. */
function periodProblem(data: Dataset, yearId: string, input: InvoiceInput['period']) {
  const year = data.years.find((row) => row.id === yearId)!;
  if (input.schedule === 'monthly') {
    if (!input.month || input.termId) return 'required';
    const inside =
      input.month >= year.startsOn.slice(0, 7) && input.month <= year.endsOn.slice(0, 7);
    return inside ? null : 'outside';
  }
  if (input.schedule === 'term') {
    if (!input.termId || input.month) return 'required';
    const term = data.terms.find((row) => row.id === input.termId);
    return term?.yearId === yearId ? null : 'unknown';
  }
  return input.month || input.termId ? 'malformed' : null;
}

const activeCategory = (data: Dataset, id: string) =>
  data.feeCategories.some((row) => row.id === id && row.status === 'active');

function planProblem(data: Dataset, body: InvoiceBatchPlan) {
  const fields: Fields = {};
  const year = yearProblem(data, body.yearId);
  if (year) fields.yearId = year;
  else {
    const wrong = periodProblem(data, body.yearId, body.period);
    if (wrong) fields.period = wrong;
  }
  if (!body.classIds.every((id) => data.classes.some((row) => row.id === id))) {
    fields.classIds = 'unknown';
  }
  const section = data.sections.find((row) => row.id === body.sectionId);
  if (
    body.sectionId &&
    (section?.yearId !== body.yearId || !body.classIds.includes(section.classId))
  ) {
    fields.sectionId = 'unknown';
  }
  if (!body.categoryIds.every((id) => activeCategory(data, id))) fields.categoryIds = 'unknown';
  if (body.dueOn < today()) fields.dueOn = 'past';
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

const plan = {
  yearId: shape.id,
  classIds: shape.list(shape.id, { most: 30, tooMany: 'too_many', unique: true }),
  sectionId: shape.nullable(shape.id),
  categoryIds: shape.list(shape.id, { most: 20, tooMany: 'too_many', unique: true }),
  period,
  dueOn: shape.day,
};
const notEmpty = (body: { classIds: string[]; categoryIds: string[] }) => {
  const fields: Fields = {};
  if (body.classIds.length === 0) fields.classIds = 'nothing_chosen';
  if (body.categoryIds.length === 0) fields.categoryIds = 'nothing_chosen';
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
};

/* ------------------------------------------------------------- Categories */

const categoryShape = {
  name: shape.bothNames,
  code: shape.words(20, { required: true }),
  kind: shape.oneOf(['admission', 'tuition', 'examination', 'other']),
  incomeAccountId: shape.id,
};

function categoryProblem(data: Dataset, body: FeeCategoryInput, ownId = '') {
  const fields: Fields = {};
  const account = data.ledgerAccounts.find((row) => row.id === body.incomeAccountId);
  if (account?.type !== 'income') fields.incomeAccountId = 'unknown';
  const code = body.code.trim().toUpperCase();
  if (data.feeCategories.some((row) => row.id !== ownId && row.code === code)) {
    fields.code = 'duplicate';
  }
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

const tidyName = ({ en, bn }: LocalizedText) => ({ en: en.trim(), bn: bn.trim() });
const ownId = (data: Dataset, prefix: string) => {
  data.financeNumbers[prefix] = (data.financeNumbers[prefix] ?? 0) + 1;
  return `${prefix}_${data.institution}_${data.financeNumbers[prefix]}`;
};

/* ------------------------------------------------------------- Structures */

const structureShape = {
  name: shape.bothNames,
  yearId: shape.id,
  classId: shape.id,
  campusId: shape.nullable(shape.id),
  groupId: shape.nullable(shape.id),
  items: shape.list(
    shape.record({
      categoryId: shape.id,
      amountMinor: amount,
      schedule: shape.oneOf(schedules),
      dueDay: shape.whole(1, 28),
    }),
    { most: 20, tooMany: 'too_many' },
  ),
};

function structureProblem(data: Dataset, body: FeeStructureInput) {
  const fields: Fields = {};
  const year = yearProblem(data, body.yearId);
  if (year) fields.yearId = year;
  if (!data.classes.some((row) => row.id === body.classId)) fields.classId = 'unknown';
  if (body.campusId && !data.campuses.some((row) => row.id === body.campusId)) {
    fields.campusId = 'unknown';
  }
  if (body.groupId && !data.groups.some((row) => row.id === body.groupId)) {
    fields.groupId = 'unknown';
  }
  if (body.items.length === 0) fields.items = 'required';
  for (const [index, item] of body.items.entries()) {
    if (!activeCategory(data, item.categoryId)) fields[`items.${index}.categoryId`] = 'unknown';
    else if (body.items.findIndex((one) => one.categoryId === item.categoryId) < index) {
      fields[`items.${index}.categoryId`] = 'twice';
    }
  }
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

/** Whether some student could be asked for the same category by both. */
const overlap = (a: FeeStructureRow, b: FeeStructureRow) =>
  a.yearId === b.yearId &&
  a.classId === b.classId &&
  (a.campusId === null || b.campusId === null || a.campusId === b.campusId) &&
  (a.groupId === null || b.groupId === null || a.groupId === b.groupId) &&
  a.items.some((item) => b.items.some((other) => other.categoryId === item.categoryId));

const nextStates: Record<FeeStructureStatus, readonly FeeStructureStatus[]> = {
  draft: ['active', 'archived'],
  active: ['archived'],
  archived: [],
};

const structureInput = (body: FeeStructureInput) => ({
  name: tidyName(body.name),
  yearId: body.yearId,
  classId: body.classId,
  campusId: body.campusId,
  groupId: body.groupId,
  items: body.items.map(({ categoryId, amountMinor, schedule, dueDay }) => ({
    categoryId,
    amountMinor,
    schedule,
    dueDay,
  })),
});

/* --------------------------------------------------------------- Handlers */

export const scopeFilters = ['open', 'unpaid', 'partially_paid', 'paid', 'overdue', 'cancelled'];

export const financeBillingHandlers = [
  reading('/finance/overview', 'finance.view', (context, request) => {
    const wrong = monthFilter(request);
    if (wrong) return wrong;
    const { data, payrollIncluded } = booksFor(context.session, context.read());
    return overviewOf(deskOf(data), queryOf(request), payrollIncluded);
  }),

  reading('/finance/options', 'finance.view', (context) => {
    const data = context.read();
    const options: FinanceOptions = {
      today: today(),
      years: data.years.map(({ id, name, status, startsOn, endsOn }) => ({
        id,
        name,
        status,
        startsOn,
        endsOn,
      })),
      campuses: data.campuses.map(({ id, name }) => ({ id, name })),
      classes: data.classes.map(({ id, name }) => ({
        id,
        name,
        sections: data.sections
          .filter((row) => row.classId === id && row.status === 'active')
          .map((row) => ({ id: row.id, name: row.name })),
      })),
      groups: data.groups.map(({ id, name }) => ({ id, name })),
      terms: data.terms.map(({ id, name, yearId }) => ({ id, name, yearId })),
      categories: data.feeCategories.map((row) => categoryView(data, row)),
    };
    return options;
  }),

  reading('/finance/categories', 'finance.view', (context) => {
    const data = context.read();
    return context.empty ? [] : data.feeCategories.map((row) => categoryView(data, row));
  }),

  creation<FeeCategoryInput, Dataset['feeCategories'][number]>({
    path: '/finance/categories',
    permission: 'finance.configure',
    shape: categoryShape,
    find: (data, _, id) => data.feeCategories.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const wrong = categoryProblem(data, body);
      if (wrong) return wrong;
      const row = {
        id: ownId(data, 'fee'),
        version: 1,
        name: tidyName(body.name),
        code: body.code.trim().toUpperCase(),
        kind: body.kind,
        incomeAccountId: body.incomeAccountId,
        status: 'active' as const,
      };
      data.feeCategories.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'fee_category',
        resourceId: row.id,
        resourceName: row.name,
      });
      return row;
    },
    view: ({ data, row }) => categoryView(data, row),
  }),

  change<FeeCategoryInput & { version: number }, Dataset['feeCategories'][number]>({
    path: '/finance/categories/:categoryId',
    method: 'put',
    permission: 'finance.configure',
    shape: { ...categoryShape, version: shape.version },
    find: (data, _, { categoryId }) => data.feeCategories.find((row) => row.id === categoryId),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const wrong = categoryProblem(data, body, row.id);
      if (wrong) return wrong;
      const used = data.invoices.some((item) =>
        item.lines.some((line) => line.categoryId === row.id),
      );
      // The ledger already says where this income went, so that cannot be told differently now.
      if (used && (body.incomeAccountId !== row.incomeAccountId || body.kind !== row.kind)) {
        return conflict(body.kind === row.kind ? 'incomeAccountId' : 'kind', 'in_use');
      }
      const next = {
        name: tidyName(body.name),
        code: body.code.trim().toUpperCase(),
        kind: body.kind,
        incomeAccountId: body.incomeAccountId,
      };
      audit(data, context.session, {
        action: 'updated',
        resource: 'fee_category',
        resourceId: row.id,
        resourceName: next.name,
        changes: changesBetween(data, row, next),
      });
      Object.assign(row, next, { version: row.version + 1 });
    },
    view: ({ data, row }) => categoryView(data, row),
  }),

  change<{ version: number; status: 'active' | 'archived' }, Dataset['feeCategories'][number]>({
    path: '/finance/categories/:categoryId/status',
    permission: 'finance.configure',
    shape: { version: shape.version, status: shape.oneOf(['active', 'archived']) },
    find: (data, _, { categoryId }) => data.feeCategories.find((row) => row.id === categoryId),
    refusal: ({ data, body, row }) => {
      if (body.status === row.status) return { fields: { status: 'state' } };
      const asked = data.feeStructures.some(
        (item) => item.status === 'active' && item.items.some((part) => part.categoryId === row.id),
      );
      return body.status === 'archived' && asked ? { fields: { status: 'in_use' } } : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      row.status = body.status;
      row.version += 1;
      audit(data, context.session, {
        action: body.status === 'archived' ? 'archived' : 'restored',
        resource: 'fee_category',
        resourceId: row.id,
        resourceName: row.name,
      });
    },
    view: ({ data, row }) => categoryView(data, row),
  }),

  reading('/finance/structures', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { status: ['draft', 'active', 'archived'] }, []);
    if (wrong) return wrong;
    const data = context.read();
    const query = queryOf(request);
    return (context.empty ? [] : data.feeStructures)
      .filter(
        (row) =>
          (!query.get('yearId') || row.yearId === query.get('yearId')) &&
          (!query.get('classId') || row.classId === query.get('classId')) &&
          (!query.get('status') || row.status === query.get('status')),
      )
      .map((row) => structureView(data, row));
  }),

  creation<FeeStructureInput, FeeStructureRow>({
    path: '/finance/structures',
    permission: 'finance.configure',
    shape: structureShape,
    find: (data, _, id) => data.feeStructures.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const wrong = structureProblem(data, body);
      if (wrong) return wrong;
      const row: FeeStructureRow = {
        id: ownId(data, 'fst'),
        version: 1,
        ...structureInput(body),
        status: 'draft',
      };
      data.feeStructures.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'fee_structure',
        resourceId: row.id,
        resourceName: row.name,
      });
      return row;
    },
    view: ({ data, row }) => structureView(data, row),
  }),

  change<FeeStructureInput & { version: number }, FeeStructureRow>({
    path: '/finance/structures/:structureId',
    method: 'put',
    permission: 'finance.configure',
    shape: { ...structureShape, version: shape.version },
    find: (data, _, { structureId }) => data.feeStructures.find((row) => row.id === structureId),
    refusal: ({ row }) => (row.status === 'draft' ? null : { fields: { status: 'not_a_draft' } }),
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const wrong = structureProblem(data, body);
      if (wrong) return wrong;
      Object.assign(row, structureInput(body), { version: row.version + 1 });
      audit(data, context.session, {
        action: 'updated',
        resource: 'fee_structure',
        resourceId: row.id,
        resourceName: row.name,
      });
    },
    view: ({ data, row }) => structureView(data, row),
  }),

  change<{ version: number; status: FeeStructureStatus }, FeeStructureRow>({
    path: '/finance/structures/:structureId/status',
    permission: 'finance.configure',
    shape: { version: shape.version, status: shape.oneOf(['draft', 'active', 'archived']) },
    find: (data, _, { structureId }) => data.feeStructures.find((row) => row.id === structureId),
    refusal: ({ data, body, row }): Refusal | null => {
      if (!nextStates[row.status].includes(body.status)) return { fields: { status: 'state' } };
      if (body.status !== 'active') return null;
      if (yearProblem(data, row.yearId)) return { fields: { yearId: 'closed' }, locked: true };
      if (!row.items.every((item) => activeCategory(data, item.categoryId))) {
        return { fields: { items: 'unknown' } };
      }
      return data.feeStructures.some((item) => item.status === 'active' && overlap(item, row))
        ? { fields: { status: 'overlap' } }
        : null;
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      row.status = body.status;
      row.version += 1;
      audit(data, context.session, {
        action: body.status === 'archived' ? 'archived' : 'status_changed',
        resource: 'fee_structure',
        resourceId: row.id,
        resourceName: row.name,
        changes: [{ field: 'status', before: null, after: plain(body.status) }],
      });
    },
    view: ({ data, row }) => structureView(data, row),
  }),

  http.post(url('/finance/invoice-batches/preview'), async (info) => {
    const context = await open(info, 'finance.bill');
    if (context instanceof Response) return context;
    const body = await shape.bodyAs<InvoiceBatchPlan>(info.request, plan);
    if (body instanceof Response) return body;
    const data = context.read();
    const wrong = notEmpty(body) ?? planProblem(data, body);
    if (wrong) return wrong;
    const { ready, skipped } = planBatch(data, body);
    const desk = deskOf(data);
    const lines = ready.map(({ studentId, lines: own, adjustedMinor }) => {
      const grossMinor = sumOf(own, (line) => line.amountMinor);
      return {
        student: desk.student(studentId),
        grossMinor,
        adjustedMinor,
        billedMinor: grossMinor - adjustedMinor,
      };
    });
    return HttpResponse.json({
      ready: lines,
      skipped: skipped.map(({ studentId, reason }) => ({
        student: desk.student(studentId),
        reason,
      })),
      grossMinor: addUp(lines.map((line) => line.grossMinor)),
      adjustedMinor: addUp(lines.map((line) => line.adjustedMinor)),
      billedMinor: addUp(lines.map((line) => line.billedMinor)),
    });
  }),

  creation<InvoiceBatchInput, Dataset['invoiceBatches'][number]>({
    path: '/finance/invoice-batches',
    permission: 'finance.bill',
    shape: { ...plan, submissionKey: shape.submissionKey },
    find: (data, _, id) => data.invoiceBatches.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const wrong = notEmpty(body) ?? planProblem(data, body);
      if (wrong) return wrong;
      if (planBatch(data, body).ready.length === 0) {
        return conflict('classIds', 'nothing_to_bill');
      }
      const batch = issueBatch(data, body, doing(context, clock.now));
      audit(data, context.session, {
        action: 'created',
        resource: 'invoice_batch',
        resourceId: batch.id,
        resourceName: plain(`${batch.id}, ${batch.created}`),
      });
      return batch;
    },
    view: ({ row }) => row,
  }),

  reading('/finance/invoices', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { status: scopeFilters }, []) ?? monthFilter(request);
    if (wrong) return wrong;
    const desk = deskOf(context.read());
    const query = queryOf(request);
    const rows = context.empty ? [] : invoicesMatching(desk, query);
    const { items, pageInfo } = paginate(rows, request);
    return {
      items: items.map((book) => invoiceSummary(desk, book)),
      pageInfo,
      totals: invoiceTotals(rows, query.get('categoryId')),
    };
  }),

  creation<InvoiceInput, { id: string }>({
    path: '/finance/invoices',
    permission: 'finance.bill',
    shape: {
      studentId: shape.id,
      yearId: shape.id,
      period,
      lines: shape.list(
        shape.record({ categoryId: shape.id, amountMinor: amount, note: shape.words(120) }),
        { most: 20, tooMany: 'too_many' },
      ),
      dueOn: shape.day,
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => invoiceBy(data, id),
    create: ({ context, data, body }) => {
      const fields: Fields = {};
      const year = yearProblem(data, body.yearId);
      if (year) fields.yearId = year;
      else {
        const wrong = periodProblem(data, body.yearId, body.period);
        if (wrong) fields.period = wrong;
      }
      const student = data.students.find((row) => row.id === body.studentId);
      if (!student) fields.studentId = 'unknown';
      else if (!enrollmentIn(data, student.id, body.yearId)) fields.studentId = 'not_enrolled';
      if (body.lines.length === 0) fields.lines = 'required';
      if (body.dueOn < today()) fields.dueOn = 'past';
      const known = student ? chargesOf(data, student.id) : new Set<string>();
      for (const [index, line] of body.lines.entries()) {
        const at = `lines.${index}.categoryId`;
        if (!activeCategory(data, line.categoryId)) {
          fields[at] = 'unknown';
          continue;
        }
        const key = chargeKey(data, body.yearId, body.period, line);
        if (known.has(key)) fields[at] = 'duplicate';
        known.add(key);
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const by = doing(context, clock.now);
      const row = addInvoice(data, body, by);
      postInvoices(data, row.id, [row], by);
      applyStanding(data, row, by);
      audit(data, context.session, {
        action: 'created',
        resource: 'invoice',
        resourceId: row.id,
        resourceName: nameOf(data, row.studentId, row.number),
      });
      return row;
    },
    view: ({ data, row }) => {
      const desk = deskOf(data);
      return invoiceView(desk, desk.books.get(row.id)!);
    },
  }),

  reading('/finance/invoices/:invoiceId', 'finance.view', (context, _, { invoiceId }) => {
    const desk = deskOf(context.read());
    const book = desk.books.get(invoiceId!);
    return book ? invoiceView(desk, book) : missing();
  }),

  change<{ version: number; reason: string; submissionKey: string }, { id: string }>({
    path: '/finance/invoices/:invoiceId/cancellation',
    permission: 'finance.bill',
    shape: {
      version: shape.version,
      submissionKey: shape.submissionKey,
      reason: shape.words(500, { required: true }),
    },
    find: (data, _, { invoiceId }) => invoiceBy(data, invoiceId!),
    refusal: ({ data, row }) => {
      const book = booksOf(data).get(row.id)!;
      if (book.row.cancelled) return { fields: { status: 'state' } };
      if (book.pendingMinor > 0) return { fields: { status: 'in_progress' } };
      return book.paidMinor > 0 ? { fields: { status: 'paid' } } : null;
    },
    versionOf: (row) => (row as Dataset['invoices'][number]).version,
    run: ({ context, data, body, row }) => {
      const book = booksOf(data).get(row.id)!;
      cancelInvoice(data, book, { ...doing(context, clock.now), reason: body.reason.trim() });
      audit(data, context.session, {
        action: 'status_changed',
        resource: 'invoice',
        resourceId: row.id,
        resourceName: nameOf(data, book.row.studentId, book.row.number),
        reason: body.reason,
      });
    },
    view: ({ data, row }) => {
      const desk = deskOf(data);
      return invoiceView(desk, desk.books.get(row.id)!);
    },
  }),

  reading('/finance/students', 'finance.view', (context, request) => {
    const data = context.read();
    const desk = deskOf(data);
    const q = queryOf(request).get('q')?.trim().toLowerCase() ?? '';
    const found = (context.empty ? [] : data.students).filter((row) => {
      const { name, institutionalId } = desk.student(row.id);
      return [name.en, name.bn, institutionalId].some((word) => word.toLowerCase().includes(q));
    });
    const { items, pageInfo } = paginate(found, request);
    const books = [...desk.books.values()];
    return {
      items: items.map(({ id }) => {
        const own = books.filter((book) => book.row.studentId === id);
        const { billedMinor, paidMinor, dueMinor, overdueMinor } = accountSummary(own);
        return {
          student: desk.student(id),
          billedMinor,
          paidMinor,
          dueMinor,
          overdueMinor,
          openInvoices: own.filter((book) => book.dueMinor > 0).length,
        };
      }),
      pageInfo,
    };
  }),

  reading('/finance/students/:studentId', 'finance.view', (context, _, { studentId }) => {
    const data = context.read();
    if (!data.students.some((row) => row.id === studentId)) return missing();
    return feesOf(data, studentId!, { kind: 'office' });
  }),
];
