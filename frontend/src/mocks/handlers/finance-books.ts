import { http, HttpResponse } from 'msw';
import type {
  DailyCollection,
  ExceptionResolution,
  FinanceExport,
  FinanceExportInput,
  IncomeStatement,
  JournalInput,
  LedgerAccountInput,
  LocalizedText,
  MoneyEntryInput,
  PaymentProvider,
} from '@/api/types';
import { plainTaka, sumOf } from '@/platform/finance/money';
import { isBalanced } from '@/platform/finance/rules';
import { isCalendarDay } from '@/shared/calendar-day';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import type { Refusal } from '../data/discipline';
import { failPayment, paymentBy } from '../data/finance';
import {
  dayTotals,
  invoicesMatching,
  invoiceTotals,
  monthsOf,
  paymentsMatching,
  type Query,
} from '../data/finance-lists';
import type { ExceptionRow, JournalRow, MoneyEntryRow, SettlementRow } from '../data/finance-types';
import {
  canReverse,
  deskOf,
  entryView,
  exceptionView,
  actionsFor,
  invoiceSummary,
  journalView,
  paymentView,
  receiptView,
  settlementView,
} from '../data/finance-views';
import { booksFor, cannotTake, seesPayroll, type Books } from '../data/ledger-access';
import {
  balanceOf,
  balancesOf,
  credit,
  debit,
  nextDocument,
  post,
  resultOf,
  reversalOf,
  reverse,
} from '../data/ledger';
import { plain } from '../data/names';
import { askProvider, resolve, runSettlement } from '../data/provider';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, open, paginate, queryOf, url, type Context } from '../http';
import type { Fields } from '../rules/academics';
import * as shape from '../rules/shape';
import { conflict } from './exam-commands';
import { amount } from './finance-billing';
import { change, creation, doing, reading } from './finance-commands';
import { duesAnswer } from './finance-decisions';
import { methods, providers } from './finance-payments';

const reason = shape.words(500, { required: true });
const onDay = (day: string) => (day > today() ? { on: 'future' } : null);
const within = (day: string, query: Query) =>
  (!query.get('from') || day >= query.get('from')!) &&
  (!query.get('to') || day <= query.get('to')!);

/* ---------------------------------------------------------------- Lists */

function accountsOf({ data, payrollIncluded }: Books) {
  const balances = balancesOf(data);
  const accounts = [...data.ledgerAccounts]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((row) => {
      const { debitMinor, creditMinor } = balances.get(row.id) ?? { debitMinor: 0, creditMinor: 0 };
      return { ...row, debitMinor, creditMinor, balanceMinor: balanceOf(data, row.id) };
    });
  return {
    accounts,
    debitMinor: sumOf(accounts, (row) => row.debitMinor),
    creditMinor: sumOf(accounts, (row) => row.creditMinor),
    payrollIncluded,
  };
}

const newestJournal = (a: JournalRow, b: JournalRow) =>
  b.on.localeCompare(a.on) || b.number.localeCompare(a.number);

function journalsMatching(data: Dataset, query: Query) {
  const q = query.get('q')?.trim().toLowerCase() ?? '';
  const accountId = query.get('accountId');
  return data.journals
    .filter(
      (row) =>
        within(row.on, query) &&
        (!query.get('source') || row.source === query.get('source')) &&
        (!accountId || row.lines.some((line) => line.accountId === accountId)) &&
        [row.number, row.narration.en, row.narration.bn].some((word) =>
          word.toLowerCase().includes(q),
        ),
    )
    .sort(newestJournal);
}

function entriesMatching(data: Dataset, query: Query) {
  const q = query.get('q')?.trim().toLowerCase() ?? '';
  return data.moneyEntries
    .filter(
      (row) =>
        within(row.on, query) &&
        (!query.get('kind') || row.kind === query.get('kind')) &&
        (!query.get('accountId') || row.accountId === query.get('accountId')) &&
        [row.number, row.reference, row.party, row.note].some((word) =>
          word.toLowerCase().includes(q),
        ),
    )
    .sort((a, b) => b.on.localeCompare(a.on) || b.number.localeCompare(a.number));
}

/* -------------------------------------------------------------- Reports */

function daily(data: Dataset, on: string): DailyCollection {
  const { rows, refundedMinor } = dayTotals(data, on);
  const desk = deskOf(data);
  const receipts = rows.map((row) => receiptView(desk, row));
  const collectedMinor = sumOf(rows, (row) => row.amountMinor);
  const collectors = [
    ...Map.groupBy(rows, (row) => (row.channel === 'online' ? 'online' : row.startedById)),
  ];
  return {
    on,
    methods: methods
      .map((method) => ({ method, own: rows.filter((row) => row.method === method) }))
      .filter(({ own }) => own.length > 0)
      .map(({ method, own }) => ({
        method,
        count: own.length,
        amountMinor: sumOf(own, (row) => row.amountMinor),
      })),
    collectors: collectors.map(([, own]) => ({
      name: receipts.find((row) => row.paymentId === own[0]!.id)!.collectedBy,
      count: own.length,
      amountMinor: sumOf(own, (row) => row.amountMinor),
    })),
    receipts,
    collectedMinor,
    refundedMinor,
    netMinor: collectedMinor - refundedMinor,
  };
}

function statement({ data, payrollIncluded }: Books, query: Query): IncomeStatement {
  const chosen = query.get('month');
  const { year, months } = monthsOf(data, query.get('yearId'));
  const from = chosen ? `${chosen}-01` : year.startsOn;
  const to = chosen ? lastDay(chosen) : year.endsOn;
  return {
    from,
    to,
    payrollIncluded,
    ...resultOf(data, from, to),
    months: (chosen ? [chosen] : months).map((month) => {
      const { incomeMinor, expenseMinor, netMinor } = resultOf(data, `${month}-01`, `${month}-31`);
      return { month, incomeMinor, expenseMinor, netMinor };
    }),
  };
}

const lastDay = (month: string) => {
  const [year, number] = month.split('-').map(Number) as [number, number];
  return `${month}-${new Date(Date.UTC(year, number, 0)).getUTCDate()}`;
};

function concessions(data: Dataset, query: Query) {
  const from = query.get('from') ?? `${today().slice(0, 4)}-01-01`;
  const to = query.get('to') ?? today();
  const inside = (at: string) => at.slice(0, 10) >= from && at.slice(0, 10) <= to;
  // What was taken back again does not count, and neither does a cancelled invoice.
  const adjusted = data.adjustments.filter(
    (row) =>
      inside(row.at) &&
      !row.reversedAt &&
      !data.invoices.find((invoice) => invoice.id === row.invoiceId)!.cancelled,
  );
  const refunds = data.refunds.filter((row) => row.paidAt && inside(row.paidAt));
  const kinds = ['discount', 'scholarship', 'correction', 'refund_write_off'] as const;
  return {
    from,
    to,
    concessions: kinds.map((kind) => {
      const rows = adjusted.filter((row) => row.kind === kind);
      return { kind, count: rows.length, amountMinor: sumOf(rows, (row) => row.amountMinor) };
    }),
    refunds: (['due_again', 'written_off'] as const).map((treatment) => {
      const rows = refunds.filter((row) => row.treatment === treatment);
      return { treatment, count: rows.length, amountMinor: sumOf(rows, (row) => row.amountMinor) };
    }),
    adjustedMinor: sumOf(adjusted, (row) => row.amountMinor),
    refundedMinor: sumOf(refunds, (row) => row.amountMinor),
  };
}

/** The filters of a report, checked like the ones of its page. */
function dayFilters(query: Query) {
  const fields: Fields = {};
  for (const key of ['on', 'from', 'to']) {
    const value = query.get(key);
    if (value !== null && !isCalendarDay(value)) fields[key] = 'malformed';
  }
  if (!fields.from && !fields.to && query.get('from') && query.get('to')) {
    if (query.get('from')! > query.get('to')!) fields.to = 'range';
  }
  const month = query.get('month');
  if (month !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fields.month = 'malformed';
  return Object.keys(fields).length > 0 ? fieldsProblem(fields) : null;
}

/* -------------------------------------------------------------- Exports */

const heads = {
  number: { en: 'Number', bn: 'নম্বর' },
  student: { en: 'Student', bn: 'শিক্ষার্থী' },
  id: { en: 'Student ID', bn: 'শিক্ষার্থী আইডি' },
  issued: { en: 'Issued on', bn: 'তৈরির তারিখ' },
  due_on: { en: 'Due on', bn: 'পরিশোধের শেষ তারিখ' },
  status: { en: 'Status', bn: 'অবস্থা' },
  billed: { en: 'Billed (BDT)', bn: 'ধার্য (টাকা)' },
  paid: { en: 'Paid (BDT)', bn: 'পরিশোধিত (টাকা)' },
  due: { en: 'Due (BDT)', bn: 'বকেয়া (টাকা)' },
  overdue: { en: 'Overdue (BDT)', bn: 'মেয়াদোত্তীর্ণ (টাকা)' },
  date: { en: 'Date', bn: 'তারিখ' },
  method: { en: 'Method', bn: 'মাধ্যম' },
  amount: { en: 'Amount (BDT)', bn: 'পরিমাণ (টাকা)' },
  refunded: { en: 'Refunded (BDT)', bn: 'ফেরত (টাকা)' },
  receipt: { en: 'Receipt', bn: 'রসিদ' },
  account: { en: 'Account', bn: 'খাত' },
  code: { en: 'Code', bn: 'কোড' },
  kind: { en: 'Kind', bn: 'ধরন' },
  count: { en: 'Number of cases', bn: 'সংখ্যা' },
  narration: { en: 'Description', bn: 'বিবরণ' },
  debit: { en: 'Debit (BDT)', bn: 'ডেবিট (টাকা)' },
  credit: { en: 'Credit (BDT)', bn: 'ক্রেডিট (টাকা)' },
  reason: { en: 'Reason', bn: 'কারণ' },
} satisfies Record<string, LocalizedText>;
type Head = keyof typeof heads;

const table = (columns: Head[], rows: string[][]) => ({
  columns: columns.map((key) => heads[key]),
  rows,
});

/** Every report counts with the function of its own page, so a file never says something else. */
function rowsFor(
  books: Books,
  report: FinanceExportInput['report'],
  query: Query,
): Pick<FinanceExport, 'columns' | 'rows'> {
  const { data } = books;
  const desk = deskOf(data);
  if (report === 'invoices') {
    const invoices = invoicesMatching(desk, query);
    const totals = invoiceTotals(invoices, query.get('categoryId'));
    return table(
      ['number', 'id', 'student', 'issued', 'due_on', 'status', 'billed', 'paid', 'due'],
      [
        ...invoices
          .map((book) => invoiceSummary(desk, book))
          .map((row) => [
            row.number,
            row.student.institutionalId,
            row.student.name.en,
            row.issuedOn,
            row.dueOn,
            row.status,
            plainTaka(row.billedMinor),
            plainTaka(row.paidMinor),
            plainTaka(row.dueMinor),
          ]),
        ...total(5, [totals.billedMinor, totals.paidMinor, totals.dueMinor]),
      ],
    );
  }
  if (report === 'payments' || report === 'daily') {
    const rows =
      report === 'daily'
        ? dayTotals(data, query.get('on') ?? today()).rows
        : paymentsMatching(desk, query);
    const views = rows.map((row) => paymentView(desk, row));
    const counted = views.filter((row) => row.receiptId);
    return table(
      ['number', 'receipt', 'date', 'id', 'student', 'method', 'status', 'amount', 'refunded'],
      [
        ...views.map((row) => [
          row.reference,
          row.receiptNumber ?? '',
          (row.confirmedAt ?? row.startedAt).slice(0, 10),
          row.student.institutionalId,
          row.student.name.en,
          row.method,
          row.status,
          plainTaka(row.amountMinor),
          plainTaka(row.refundedMinor),
        ]),
        ...total(6, [
          sumOf(counted, (row) => row.amountMinor),
          sumOf(counted, (row) => row.refundedMinor),
        ]),
      ],
    );
  }
  if (report === 'dues') {
    const { rows, totals } = duesAnswer(data, query);
    return table(
      ['id', 'student', 'due_on', 'due', 'overdue'],
      [
        ...rows.map((row) => [
          row.student.institutionalId,
          row.student.name.en,
          row.oldestDueOn,
          plainTaka(row.dueMinor),
          plainTaka(row.overdueMinor),
        ]),
        ...total(2, [totals.dueMinor, totals.overdueMinor]),
      ],
    );
  }
  if (report === 'statement') {
    const result = statement(books, query);
    const lines = (kind: string, rows: IncomeStatement['income']) =>
      rows.map((row) => [kind, row.code, row.account.name.en, plainTaka(row.amountMinor)]);
    return table(
      ['kind', 'code', 'account', 'amount'],
      [
        ...lines('income', result.income),
        ...lines('expense', result.expenses),
        ['net', '', '', plainTaka(result.netMinor)],
        ...withoutPayroll(books, 3),
      ],
    );
  }
  if (report === 'concessions') {
    const result = concessions(data, query);
    return table(
      ['kind', 'count', 'amount'],
      [
        ...result.concessions.map((row) => [
          row.kind,
          String(row.count),
          plainTaka(row.amountMinor),
        ]),
        ...result.refunds.map((row) => [
          `refund_${row.treatment}`,
          String(row.count),
          plainTaka(row.amountMinor),
        ]),
      ],
    );
  }
  if (report === 'refunds') {
    return table(
      ['number', 'receipt', 'id', 'status', 'amount', 'reason'],
      data.refunds.map((row) => {
        const payment = paymentBy(data, row.paymentId)!;
        return [
          row.reference,
          payment.receipt!.number,
          desk.student(payment.studentId).institutionalId,
          row.status,
          plainTaka(row.amountMinor),
          row.reason,
        ];
      }),
    );
  }
  const journals = journalsMatching(data, query).map((row) => journalView(data, row));
  return table(
    ['number', 'date', 'narration', 'code', 'account', 'debit', 'credit'],
    [
      ...journals.flatMap((row) =>
        row.lines.map((line) => [
          row.number,
          row.on,
          row.narration.en,
          line.code,
          line.name.en,
          plainTaka(line.debitMinor),
          plainTaka(line.creditMinor),
        ]),
      ),
      ...withoutPayroll(books, 6),
    ],
  );
}

/** A file leaves the page that explains it, so it says itself what it does not hold. */
const withoutPayroll = ({ payrollIncluded }: Books, blanks: number) =>
  payrollIncluded ? [] : [['Payroll is not included', ...Array.from({ length: blanks }, () => '')]];

const total = (blanks: number, amounts: number[]) => [
  ['Total', ...Array.from({ length: blanks }, () => ''), ...amounts.map(plainTaka)],
];

/* ------------------------------------------------------------- Handlers */

const sources = [
  'opening',
  'invoice',
  'invoice_cancellation',
  'concession',
  'concession_reversal',
  'payment',
  'refund',
  'settlement',
  'entry',
  'manual',
  'reversal',
  'supplier_payment',
  'payroll',
  'supplier_invoice',
  'supplier_adjustment',
  'purchase_return',
  'stock_opening',
  'stock_issue',
  'stock_adjustment',
  'store_sale',
  'store_return',
];

const reportOf = <T extends object>(
  path: string,
  answer: (data: Dataset, query: Query, context: Context) => T,
) =>
  reading(path, 'finance.view', (context, request) => {
    const query = queryOf(request);
    return dayFilters(query) ?? answer(context.read(), query, context);
  });

export const financeBooksHandlers = [
  reading('/finance/accounts', 'finance.view', (context) =>
    accountsOf(booksFor(context.session, context.read())),
  ),

  creation<LedgerAccountInput, Dataset['ledgerAccounts'][number]>({
    path: '/finance/accounts',
    permission: 'finance.account',
    shape: {
      code: shape.words(4, { required: true }),
      name: shape.bothNames,
      type: shape.oneOf(['asset', 'liability', 'equity', 'income', 'expense']),
      money: shape.nullable(shape.oneOf(['cash', 'bank'])),
    },
    find: (data, _, id) => data.ledgerAccounts.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      if (!/^\d{4}$/.test(body.code)) return fieldsProblem({ code: 'account_code' });
      if (body.money && body.type !== 'asset') return fieldsProblem({ money: 'only_assets' });
      if (data.ledgerAccounts.some((row) => row.code === body.code)) {
        return fieldsProblem({ code: 'duplicate' });
      }
      const row = {
        id: `acc_${data.institution}_${body.code}`,
        code: body.code,
        name: { en: body.name.en.trim(), bn: body.name.bn.trim() },
        type: body.type,
        money: body.money,
        system: false,
      };
      data.ledgerAccounts.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'ledger_account',
        resourceId: row.id,
        resourceName: row.name,
      });
      return row;
    },
    view: ({ context, data, row }) =>
      accountsOf(booksFor(context.session, data)).accounts.find((item) => item.id === row.id)!,
  }),

  reading('/finance/entries', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { kind: ['income', 'expense'] }, ['from', 'to']);
    if (wrong) return wrong;
    const data = context.read();
    const rows = context.empty ? [] : entriesMatching(data, queryOf(request));
    const { items, pageInfo } = paginate(rows, request);
    const counted = rows.filter((row) => !reversalOf(data, row.journalId));
    const side = (kind: string) =>
      sumOf(
        counted.filter((row) => row.kind === kind),
        (row) => row.amountMinor,
      );
    return {
      items: items.map((row) => entryView(data, row)),
      pageInfo,
      totals: {
        count: rows.length,
        incomeMinor: side('income'),
        expenseMinor: side('expense'),
      },
    };
  }),

  creation<MoneyEntryInput, MoneyEntryRow>({
    path: '/finance/entries',
    permission: 'finance.account',
    shape: {
      kind: shape.oneOf(['income', 'expense']),
      accountId: shape.id,
      moneyAccountId: shape.id,
      amountMinor: amount,
      on: shape.day,
      reference: shape.words(120, { required: true }),
      party: shape.words(120, { required: true }),
      note: shape.words(500),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.moneyEntries.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const fields: Fields = { ...onDay(body.on) };
      const account = data.ledgerAccounts.find((row) => row.id === body.accountId);
      const money = data.ledgerAccounts.find((row) => row.id === body.moneyAccountId);
      if (account?.type !== body.kind || account.system) fields.accountId = 'unknown';
      if (money?.money !== 'cash' && money?.money !== 'bank') fields.moneyAccountId = 'unknown';
      const reference = body.reference.trim();
      const same = data.moneyEntries.some(
        (row) =>
          row.kind === body.kind &&
          row.reference.toLowerCase() === reference.toLowerCase() &&
          row.party.toLowerCase() === body.party.trim().toLowerCase() &&
          !reversalOf(data, row.journalId),
      );
      if (same) fields.reference = 'duplicate';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (body.kind === 'expense') {
        const bar = cannotTake(context.session, data, money!.id, body.amountMinor);
        if (bar) return conflict('amountMinor', bar);
      }
      const by = doing(context, clock.now);
      const { id, number } = nextDocument(data, body.kind === 'income' ? 'INC' : 'EXP', by.at);
      const party = body.party.trim();
      const sides: [string, string] =
        body.kind === 'income' ? [money!.id, account!.id] : [account!.id, money!.id];
      const journal = post(data, {
        source: 'entry',
        sourceId: id,
        on: body.on,
        ...by,
        narration: {
          en: `${account!.name.en}, ${party}, ${reference}`,
          bn: `${account!.name.bn}, ${party}, ${reference}`,
        },
        lines: [debit(sides[0], body.amountMinor), credit(sides[1], body.amountMinor)],
      });
      const row: MoneyEntryRow = {
        id,
        number,
        kind: body.kind,
        accountId: account!.id,
        moneyAccountId: money!.id,
        amountMinor: body.amountMinor,
        on: body.on,
        reference,
        party,
        note: body.note.trim(),
        journalId: journal.id,
        ...by,
      };
      data.moneyEntries.push(row);
      audit(data, context.session, {
        action: 'created',
        resource: 'money_entry',
        resourceId: id,
        resourceName: plain(`${number}, ${reference}`),
      });
      return row;
    },
    view: ({ data, row }) => entryView(data, row),
  }),

  reading('/finance/journals', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { source: sources }, ['from', 'to']);
    if (wrong) return wrong;
    const { data, payrollIncluded } = booksFor(context.session, context.read());
    const rows = context.empty ? [] : journalsMatching(data, queryOf(request));
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => journalView(data, row)), pageInfo, payrollIncluded };
  }),

  creation<JournalInput, JournalRow>({
    path: '/finance/journals',
    permission: 'finance.account',
    shape: {
      on: shape.day,
      narration: reason,
      lines: shape.list(
        shape.record({
          accountId: shape.id,
          debitMinor: shape.whole(0, 100_000_000_000),
          creditMinor: shape.whole(0, 100_000_000_000),
        }),
        { most: 20, tooMany: 'too_many' },
      ),
      submissionKey: shape.submissionKey,
    },
    find: (data, _, id) => data.journals.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const fields: Fields = { ...onDay(body.on) };
      const used = new Set<string>();
      for (const [index, line] of body.lines.entries()) {
        const at = `lines.${index}.accountId`;
        const account = data.ledgerAccounts.find((row) => row.id === line.accountId);
        if (!account) fields[at] = 'unknown';
        // What families owe and what providers hold follows from invoices and payments alone.
        else if (account.system) fields[at] = 'kept_by_system';
        else if (used.has(account.id)) fields[at] = 'twice';
        used.add(line.accountId);
      }
      if (!isBalanced(body.lines)) fields.lines = 'unbalanced';
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      for (const [index, line] of body.lines.entries()) {
        const { money } = data.ledgerAccounts.find((row) => row.id === line.accountId)!;
        if (!money || line.creditMinor === 0) continue;
        const bar = cannotTake(context.session, data, line.accountId, line.creditMinor);
        if (bar) return conflict(`lines.${index}.creditMinor`, bar);
      }
      const by = doing(context, clock.now);
      const { id } = nextDocument(data, 'MAN', by.at);
      const row = post(data, {
        source: 'manual',
        sourceId: id,
        on: body.on,
        ...by,
        narration: plain(body.narration.trim()),
        lines: body.lines.map(({ accountId, debitMinor, creditMinor }) => ({
          accountId,
          debitMinor,
          creditMinor,
        })),
      });
      audit(data, context.session, {
        action: 'created',
        resource: 'journal_entry',
        resourceId: row.id,
        resourceName: plain(row.number),
        reason: body.narration,
      });
      return row;
    },
    view: ({ data, row }) => journalView(data, row),
  }),

  creation<{ reason: string; submissionKey: string }, JournalRow>({
    path: '/finance/journals/:journalId/reversal',
    permission: 'finance.account',
    shape: { reason, submissionKey: shape.submissionKey },
    find: (data, _, id) => data.journals.find((row) => row.id === id),
    create: ({ context, data, body, params }) => {
      const row = data.journals.find((item) => item.id === params.journalId);
      // Somebody who may not read the entry does not learn that it is there.
      if (!row || (row.source === 'payroll' && !seesPayroll(context.session))) return missing();
      if (reversalOf(data, row.id)) return conflict('status', 'reversed');
      if (!canReverse(data, row)) return conflict('status', 'own_way_back');
      for (const line of row.lines) {
        const { money } = data.ledgerAccounts.find((item) => item.id === line.accountId)!;
        if (!money || line.debitMinor === 0) continue;
        const bar = cannotTake(context.session, data, line.accountId, line.debitMinor);
        if (bar) return conflict('status', bar);
      }
      const entry = reverse(data, row, {
        ...doing(context, clock.now),
        reason: body.reason.trim(),
      });
      audit(data, context.session, {
        action: 'revoked',
        resource: 'journal_entry',
        resourceId: row.id,
        resourceName: plain(row.number),
        reason: body.reason,
      });
      return entry;
    },
    view: ({ data, row }) => journalView(data, row),
  }),

  reading('/finance/settlements', 'finance.view', (context, request) => {
    const wrong = filtersOf(request, { provider: providers }, []);
    if (wrong) return wrong;
    const data = context.read();
    const provider = queryOf(request).get('provider');
    const rows = (context.empty ? [] : data.settlements)
      .filter((row) => !provider || row.provider === provider)
      .reverse();
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => settlementView(data, row)), pageInfo };
  }),

  creation<{ provider: PaymentProvider; submissionKey: string }, SettlementRow>({
    path: '/finance/settlements',
    permission: 'finance.reconcile',
    shape: { provider: shape.oneOf(providers), submissionKey: shape.submissionKey },
    find: (data, _, id) => data.settlements.find((row) => row.id === id),
    create: ({ context, data, body }) => {
      const row = runSettlement(data, body.provider, doing(context, clock.now));
      if (!row) return conflict('provider', 'nothing_to_settle');
      audit(data, context.session, {
        action: 'created',
        resource: 'settlement',
        resourceId: row.id,
        resourceName: plain(row.number),
      });
      return row;
    },
    view: ({ data, row }) => settlementView(data, row),
  }),

  reading('/finance/exceptions', 'finance.view', (context, request) => {
    const wrong = filtersOf(
      request,
      {
        status: ['open', 'resolved'],
        kind: [
          'missing_confirmation',
          'missing_settlement',
          'duplicate_confirmation',
          'amount_mismatch',
          'unknown_transaction',
        ],
      },
      [],
    );
    if (wrong) return wrong;
    const desk = deskOf(context.read());
    const query = queryOf(request);
    const rows = (context.empty ? [] : desk.data.financeExceptions)
      .filter(
        (row) =>
          (!query.get('status') || (query.get('status') === 'open') === !row.resolvedAt) &&
          (!query.get('kind') || row.kind === query.get('kind')),
      )
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt) || b.id.localeCompare(a.id));
    const { items, pageInfo } = paginate(rows, request);
    return { items: items.map((row) => exceptionView(desk, row)), pageInfo };
  }),

  change<ExceptionResolution, ExceptionRow>({
    path: '/finance/exceptions/:exceptionId/resolution',
    permission: 'finance.reconcile',
    shape: {
      version: shape.version,
      submissionKey: shape.submissionKey,
      action: shape.oneOf(['confirm_payment', 'fail_payment', 'note_only']),
      note: reason,
    },
    find: (data, _, { exceptionId }) =>
      data.financeExceptions.find((row) => row.id === exceptionId),
    refusal: ({ body, row }): Refusal | null => {
      if (row.resolvedAt) return { fields: { status: 'state' } };
      return actionsFor(row).includes(body.action) ? null : { fields: { action: 'not_possible' } };
    },
    versionOf: (row) => row.version,
    run: ({ context, data, body, row }) => {
      const by = doing(context, clock.now);
      const payment = row.paymentId ? paymentBy(data, row.paymentId) : undefined;
      const transaction = data.providerTransactions.find((item) => item.id === row.transactionId);
      if (body.action === 'confirm_payment') {
        // The provider says it again, or nothing is confirmed. A person alone cannot.
        if (askProvider(data, payment!, by) !== 'confirmed') {
          return conflict('action', 'not_verified');
        }
      }
      if (body.action === 'fail_payment') {
        failPayment(payment!, 'amount_mismatch', by.at);
        transaction!.closed = true;
      }
      if (row.kind === 'missing_settlement') transaction!.late = false;
      if (row.kind === 'unknown_transaction') transaction!.closed = true;
      if (row.kind === 'duplicate_confirmation' && payment!.transactionId !== transaction!.id) {
        transaction!.closed = true;
      }
      resolve(row, body.action, body.note, by);
      audit(data, context.session, {
        action: 'decided',
        resource: 'finance_exception',
        resourceId: row.id,
        resourceName: plain(row.transactionId ?? row.id),
        reason: body.note,
      });
    },
    view: ({ data, row }) => exceptionView(deskOf(data), row),
  }),

  reportOf('/finance/reports/daily', (data, query) => daily(data, query.get('on') ?? today())),
  reportOf('/finance/reports/statement', (data, query, { session }) =>
    statement(booksFor(session, data), query),
  ),
  reportOf('/finance/reports/concessions', concessions),

  http.post(url('/finance/exports'), async (info) => {
    const context = await open(info, 'finance.export');
    if (context instanceof Response) return context;
    const body = await shape.bodyAs<FinanceExportInput>(info.request, {
      report: shape.oneOf([
        'invoices',
        'payments',
        'dues',
        'daily',
        'statement',
        'concessions',
        'refunds',
        'ledger',
      ]),
      filters: (value, at, fields) => {
        const good =
          typeof value === 'object' &&
          value !== null &&
          !Array.isArray(value) &&
          Object.values(value).every((item) => typeof item === 'string');
        if (!good) fields[at] = 'malformed';
      },
    });
    if (body instanceof Response) return body;
    const query = new URLSearchParams(Object.entries(body.filters).filter(([, value]) => value));
    const wrong = dayFilters(query);
    if (wrong) return wrong;
    return context.change((data) => {
      const file = rowsFor(booksFor(context.session, data), body.report, query);
      audit(data, context.session, {
        action: 'created',
        resource: 'finance_export',
        resourceId: body.report,
        resourceName: plain(`${body.report}, ${today()}`),
      });
      const answer: FinanceExport = { fileName: `${body.report}-${today()}.csv`, ...file };
      return HttpResponse.json(answer, { status: 201 });
    });
  }),
];
