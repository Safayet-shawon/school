import { describe, expect, it } from 'vitest';
import type {
  Concession,
  DuesPage,
  FinanceExport,
  FinanceOverview,
  IncomeStatement,
  Invoice,
  InvoiceBatchPreview,
  Payment,
  Refund,
  Settlement,
} from '@/api/types';
import { setUpMockApi } from './mock-api';
import { admin, get, post, put } from './phase-03';
import {
  accountOf,
  booksAgree,
  changesNothing,
  childFees,
  collect,
  head,
  invoiceOf,
  jahangir,
  key,
  ledger,
  ok,
  openInvoices,
  records,
  step,
  stranger,
  tahmid,
} from './phase-08';

setUpMockApi();

const december = (more: object = {}) => ({
  yearId: 'year-2026',
  classIds: ['c9'],
  sectionId: null,
  categoryIds: ['fee_rajarbag_tuition'],
  period: { schedule: 'monthly', month: '2026-12', termId: null },
  dueOn: '2026-12-10',
  ...more,
});
const balance = async (code: string) =>
  (await ledger()).accounts.find((row) => row.code === code)!.balanceMinor;

describe('billing', () => {
  it('bills a class once, and says who already has an invoice', async () => {
    const preview: InvoiceBatchPreview = await changesNothing(() =>
      ok(post('/finance/invoice-batches/preview', december(), jahangir)),
    );
    expect(preview.ready.length).toBeGreaterThan(0);
    const body = { ...december(), submissionKey: key() };
    const batch = await ok(post('/finance/invoice-batches', body, jahangir), 201);
    expect(batch.created).toBe(preview.ready.length);
    expect(batch.billedMinor).toBe(preview.billedMinor);
    expect(
      await changesNothing(() => ok(post('/finance/invoice-batches', body, jahangir), 201)),
    ).toEqual(batch);
    const again = await changesNothing(() =>
      post('/finance/invoice-batches', { ...december(), submissionKey: key() }, jahangir),
    );
    expect(again.body.fields.classIds).toBe('nothing_to_bill');
    const after: InvoiceBatchPreview = await ok(
      post('/finance/invoice-batches/preview', december(), jahangir),
    );
    expect(new Set(after.skipped.map((row) => row.reason))).toEqual(new Set(['already_billed']));
    await booksAgree();
  });

  it('adds one invoice by hand, but the same charge only once', async () => {
    const body = (more: object = {}) => ({
      studentId: tahmid,
      yearId: 'year-2026',
      period: { schedule: 'once', month: null, termId: null },
      lines: [
        { categoryId: 'fee_rajarbag_laboratory', amountMinor: 50000, note: 'Broken microscope' },
      ],
      dueOn: '2026-12-01',
      submissionKey: key(),
      ...more,
    });
    const invoice: Invoice = await ok(post('/finance/invoices', body(), jahangir), 201);
    expect(invoice).toMatchObject({ status: 'unpaid', dueMinor: 50000 });
    const twice = await changesNothing(() => post('/finance/invoices', body(), jahangir));
    expect(twice.body.fields).toEqual({ 'lines.0.categoryId': 'duplicate' });
    for (const wrong of [
      { studentId: 'std_none' },
      { dueOn: '2026-11-01' },
      { lines: [] },
      { period: { schedule: 'monthly', month: '2031-01', termId: null } },
      { lines: [{ categoryId: 'fee_rajarbag_laboratory', amountMinor: -5, note: '' }] },
    ]) {
      const answer = await changesNothing(() => post('/finance/invoices', body(wrong), jahangir));
      expect(answer.status, JSON.stringify(wrong)).toBe(422);
    }
    const reason = { reason: 'Issued by mistake' };
    const path = `/finance/invoices/${invoice.id}/cancellation`;
    expect((await changesNothing(() => step(path, 9, reason))).status).toBe(409);
    const gone: Invoice = await ok(step(path, invoice.version, reason));
    expect(gone.status).toBe('cancelled');
    await booksAgree();
  });

  it('keeps an invoice somebody has paid for', async () => {
    const paid = (await accountOf()).invoices.find((row) => row.paidMinor > 0)!;
    const answer = await changesNothing(() =>
      step(`/finance/invoices/${paid.id}/cancellation`, paid.version, { reason: 'No' }),
    );
    expect(answer.body.fields.status).toBe('paid');
  });

  it('changes a structure as a draft only', async () => {
    const structures = await ok(get('/finance/structures', jahangir));
    const { id, version, ...row } = structures.find(
      (item: { status: string }) => item.status === 'draft',
    );
    const body = {
      version,
      name: row.name,
      yearId: row.year.id,
      classId: row.class.id,
      campusId: null,
      groupId: null,
      items: [
        {
          categoryId: 'fee_rajarbag_tuition',
          amountMinor: 170000,
          schedule: 'monthly',
          dueDay: 10,
        },
      ],
    };
    const saved = await ok(put(`/finance/structures/${id}`, body, jahangir));
    expect(saved.items).toHaveLength(1);
    expect(
      (await changesNothing(() => put(`/finance/structures/${id}`, body, jahangir))).status,
    ).toBe(409);
    await ok(
      post(
        `/finance/structures/${id}/status`,
        { version: version + 1, status: 'active' },
        jahangir,
      ),
    );
    const late = await changesNothing(() =>
      put(`/finance/structures/${id}`, { ...body, version: version + 2 }, jahangir),
    );
    expect(late.body.fields.status).toBe('not_a_draft');
  });
});

describe('requests and decisions', () => {
  const discount = (invoiceId: string, more: object = {}) => ({
    kind: 'discount',
    scope: 'invoice',
    studentId: tahmid,
    invoiceId,
    categoryId: null,
    yearId: null,
    amountMinor: 20000,
    percent: null,
    reason: 'Two children at the school',
    submissionKey: key(),
    ...more,
  });

  it('lets nobody decide about their own request, whatever they may do', async () => {
    const [first] = await openInvoices();
    const row: Concession = await ok(post('/finance/concessions', discount(first!.id), head), 201);
    const decide = (caller: object) =>
      step(
        `/finance/concessions/${row.id}/decision`,
        row.version,
        { decision: 'approved', note: '' },
        caller,
      );
    expect((await changesNothing(() => decide(head))).body.fields.decision).toBe('self');
    expect((await changesNothing(() => decide(jahangir))).status).toBe(403);
    expect((await invoiceOf(first!.id)).dueMinor).toBe(first!.dueMinor);
    const done: Concession = await ok(decide(admin));
    expect(done.status).toBe('approved');
    expect((await invoiceOf(first!.id)).dueMinor).toBe(first!.dueMinor - 20000);
    await booksAgree();

    const back: Concession = await ok(
      step(
        `/finance/concessions/${row.id}/reversal`,
        done.version,
        { reason: 'Wrong child' },
        head,
      ),
    );
    expect(back.status).toBe('reversed');
    const after = await invoiceOf(first!.id);
    expect(after.dueMinor).toBe(first!.dueMinor);
    // The first adjustment is still there, marked as taken back.
    expect(after.adjustments.at(-1)!.reversed).toBe(true);
    await booksAgree();
  });

  it('never takes off more than is due, also when something was paid meanwhile', async () => {
    const [first] = await openInvoices();
    const above = await changesNothing(() =>
      post(
        '/finance/concessions',
        discount(first!.id, { amountMinor: first!.dueMinor + 1 }),
        jahangir,
      ),
    );
    expect(above.body.fields.amountMinor).toBe('above_due');
    const row: Concession = await ok(
      post('/finance/concessions', discount(first!.id, { amountMinor: first!.dueMinor }), jahangir),
      201,
    );
    await ok(collect([first!.id], 100), 201);
    const late = await changesNothing(() =>
      step(
        `/finance/concessions/${row.id}/decision`,
        row.version,
        { decision: 'approved', note: '' },
        head,
      ),
    );
    expect(late.status).toBe(409);
  });

  it('refunds a confirmed payment within its limit and once', async () => {
    const [first] = await openInvoices();
    const payment: Payment = await ok(collect([first!.id], 50000), 201);
    const cash = await balance('1000');
    const ask = (amountMinor: number) =>
      post(
        '/finance/refunds',
        {
          paymentId: payment.id,
          amountMinor,
          treatment: 'due_again',
          reason: 'Paid twice',
          submissionKey: key(),
        },
        jahangir,
      );
    expect((await changesNothing(() => ask(50001))).body.fields.amountMinor).toBe(
      'above_refundable',
    );
    const refund: Refund = await ok(ask(30000), 201);
    // What waits counts too, so two requests never add up to more than the payment.
    expect((await changesNothing(() => ask(20001))).status).toBe(409);
    const payout = (version: number, submissionKey = key()) =>
      post(`/finance/refunds/${refund.id}/payout`, { version, submissionKey }, jahangir);
    expect((await changesNothing(() => payout(refund.version))).body.fields.status).toBe('state');
    const approved: Refund = await ok(
      step(
        `/finance/refunds/${refund.id}/decision`,
        refund.version,
        { decision: 'approved', note: '' },
        head,
      ),
    );
    expect(await balance('1000')).toBe(cash);
    const same = key();
    await ok(payout(approved.version, same));
    await changesNothing(() => ok(payout(approved.version, same)));
    expect((await changesNothing(() => payout(approved.version + 1))).status).toBe(409);
    expect(await balance('1000')).toBe(cash - 30000);
    const after = await invoiceOf(first!.id);
    expect(after.dueMinor).toBe(first!.dueMinor - 20000);
    // The confirmed payment itself says what it said on the day it was made.
    const kept: Payment = await ok(get(`/finance/payments/${payment.id}`, jahangir));
    expect(kept).toMatchObject({ amountMinor: 50000, refundedMinor: 30000, status: 'confirmed' });
    expect(kept.receiptNumber).toBe(payment.receiptNumber);
    await booksAgree();
  });
});

describe('ledger and reconciliation', () => {
  const entry = (more: object = {}) => ({
    kind: 'expense',
    accountId: 'acc_rajarbag_5110',
    moneyAccountId: 'acc_rajarbag_1010',
    amountMinor: 250000,
    on: '2026-11-17',
    reference: 'REP-900',
    party: 'Invented carpenter',
    note: '',
    submissionKey: key(),
    ...more,
  });
  const journal = (lines: object[]) => ({
    on: '2026-11-17',
    narration: 'Cash brought to the bank',
    lines,
    submissionKey: key(),
  });
  const line = (code: string, debitMinor: number, creditMinor: number) => ({
    accountId: `acc_rajarbag_${code}`,
    debitMinor,
    creditMinor,
  });

  it('posts an entry on both sides and refuses the same bill twice', async () => {
    const bank = await balance('1010');
    const row = await ok(post('/finance/entries', entry(), jahangir), 201);
    expect(await balance('1010')).toBe(bank - 250000);
    const twice = await changesNothing(() => post('/finance/entries', entry(), jahangir));
    expect(twice.body.fields.reference).toBe('duplicate');
    for (const wrong of [
      { accountId: 'acc_rajarbag_5900', reference: 'a' },
      { moneyAccountId: 'acc_rajarbag_1100', reference: 'b' },
      { on: '2026-11-18', reference: 'c' },
      { amountMinor: 99_999_999_999, reference: 'd' },
    ]) {
      const answer = await changesNothing(() => post('/finance/entries', entry(wrong), jahangir));
      expect(answer.status, JSON.stringify(wrong)).toBeGreaterThanOrEqual(409);
    }
    const back = await ok(
      post(
        `/finance/journals/${row.journalId}/reversal`,
        { reason: 'Wrong bill', submissionKey: key() },
        jahangir,
      ),
      201,
    );
    expect(back.source).toBe('reversal');
    expect(await balance('1010')).toBe(bank);
    const again = await changesNothing(() =>
      post(
        `/finance/journals/${row.journalId}/reversal`,
        { reason: 'Again', submissionKey: key() },
        jahangir,
      ),
    );
    expect(again.body.fields.status).toBe('reversed');
    await booksAgree();
  });

  it('takes a balanced entry only, and none on what the system keeps', async () => {
    const send = (lines: object[]) => post('/finance/journals', journal(lines), jahangir);
    await ok(send([line('1010', 500000, 0), line('1000', 0, 500000)]), 201);
    const uneven = await changesNothing(() => send([line('1010', 500, 0), line('1000', 0, 400)]));
    expect(uneven.body.fields.lines).toBe('unbalanced');
    const kept = await changesNothing(() => send([line('1100', 500, 0), line('1000', 0, 500)]));
    expect(kept.body.fields['lines.0.accountId']).toBe('kept_by_system');
    const payment = records().journals.find((row) => row.source === 'payment')!;
    const other = await changesNothing(() =>
      post(
        `/finance/journals/${payment.id}/reversal`,
        { reason: 'No', submissionKey: key() },
        jahangir,
      ),
    );
    expect(other.body.fields.status).toBe('own_way_back');
    await booksAgree();
  });

  it('moves settled money to the bank and lists what does not fit', async () => {
    const [clearing, bank] = [await balance('1021'), await balance('1010')];
    const run = () =>
      post('/finance/settlements', { provider: 'nagad', submissionKey: key() }, jahangir);
    const row: Settlement = await ok(run(), 201);
    expect(row.lines.map((item) => item.result)).toContain('unknown');
    expect(await balance('1010')).toBe(bank + row.matchedMinor);
    expect(await balance('1021')).toBe(clearing - row.matchedMinor);
    const { items } = await ok(get('/finance/exceptions?status=open', jahangir));
    const unknown = items.find((item: { kind: string }) => item.kind === 'unknown_transaction');
    const path = `/finance/exceptions/${unknown.id}/resolution`;
    const wrong = await changesNothing(() =>
      step(path, unknown.version, { action: 'confirm_payment', note: 'Guess' }),
    );
    expect(wrong.body.fields.action).toBe('not_possible');
    const done = await ok(
      step(path, unknown.version, { action: 'note_only', note: 'Asked the provider' }),
    );
    expect(done.status).toBe('resolved');
    await booksAgree();
  });
});

describe('dashboard and reports', () => {
  it('count the same money as the lists they lead to', async () => {
    for (const filter of ['', 'classId=c9', 'categoryId=fee_rajarbag_tuition', 'month=2026-10']) {
      const overview: FinanceOverview = await ok(get(`/finance/overview?${filter}`, jahangir));
      const invoices = await ok(get(`/finance/invoices?${filter}`, jahangir));
      const payments = await ok(get(`/finance/payments?${filter}`, jahangir));
      const dues: DuesPage = await ok(get(`/finance/dues?${filter}`, jahangir));
      expect(overview.outstandingMinor, filter).toBe(invoices.totals.dueMinor);
      expect(overview.outstandingMinor, filter).toBe(dues.totals.dueMinor);
      expect(overview.overdueMinor, filter).toBe(dues.totals.overdueMinor);
      expect(overview.collectedMinor, filter).toBe(payments.totals.netMinor);
    }
  });

  it('take a new payment in everywhere at once', async () => {
    const read = async () => {
      const overview: FinanceOverview = await ok(get('/finance/overview', jahangir));
      const daily = await ok(get('/finance/reports/daily', jahangir));
      return [overview.collectedMinor, overview.today.cashMinor, daily.collectedMinor];
    };
    const before = await read();
    const [first] = await openInvoices();
    await ok(collect([first!.id], 12345), 201);
    expect(await read()).toEqual(before.map((value) => value + 12345));
  });

  it('give an income statement that agrees with the ledger', async () => {
    const year: IncomeStatement = await ok(get('/finance/reports/statement', jahangir));
    expect(year.netMinor).toBe(year.incomeMinor - year.expenseMinor);
    expect(year.months.reduce((sum, row) => sum + row.netMinor, 0)).toBe(year.netMinor);
    const { accounts } = await ledger();
    const income = accounts.filter((row) => row.type === 'income');
    expect(income.reduce((sum, row) => sum + row.balanceMinor, 0)).toBe(year.incomeMinor);
    expect((await get('/finance/reports/statement?month=2026-13', jahangir)).status).toBe(422);
  });

  it('export what the page shows, and only for people who may', async () => {
    const send = (report: string, caller: object, filters = {}) =>
      post('/finance/exports', { report, filters }, caller);
    for (const report of [
      'invoices',
      'payments',
      'dues',
      'daily',
      'statement',
      'concessions',
      'refunds',
      'ledger',
    ]) {
      const file: FinanceExport = await ok(send(report, jahangir), 201);
      expect(
        file.rows.every((row) => row.length === file.columns.length),
        report,
      ).toBe(true);
      expect(file.rows.length, report).toBeGreaterThan(0);
    }
    const nobody = await changesNothing(() => send('invoices', { account: 'usr_tahmid' }));
    expect(nobody.status).toBe(403);
    expect((await changesNothing(() => send('salaries', jahangir))).status).toBe(422);
    const file: FinanceExport = await ok(send('dues', jahangir, { classId: 'c9' }), 201);
    const dues: DuesPage = await ok(get('/finance/dues?classId=c9', jahangir));
    expect(file.rows).toHaveLength(dues.totals.students + 1);
  });
});

describe('reminders', () => {
  it('are queued once a day and reach the family with what is still due', async () => {
    const ask = (studentIds: string[]) =>
      post('/finance/reminders', { studentIds, submissionKey: key() }, jahangir);
    expect(await ok(ask([tahmid]), 201)).toEqual({ count: 1 });
    expect((await changesNothing(() => ask([tahmid]))).body.fields.studentIds).toBe(
      'reminded_today',
    );
    const body = { submissionKey: key() };
    expect(await ok(post('/finance/reminders/dispatch', body, jahangir))).toEqual({ count: 1 });
    expect(
      (await changesNothing(() => post('/finance/reminders/dispatch', body, jahangir))).status,
    ).toBe(200);
    const notes = records().notifications.filter((row) => row.kind === 'finance');
    expect(notes.map((row) => row.to)).toContainEqual({
      childId: tahmid,
      guardianId: 'usr_shirin',
    });
  });
});

describe('who may do what', () => {
  it('keeps every office path closed for everybody else', async () => {
    const paths = [
      '/finance/overview',
      '/finance/invoices',
      '/finance/payments',
      `/finance/students/${tahmid}`,
      '/finance/journals',
      '/finance/reports/daily',
    ];
    for (const account of ['usr_tahmid', 'usr_shirin', 'usr_nasrin']) {
      for (const path of paths) {
        expect((await get(path, { account })).status, `${account} ${path}`).toBe(403);
      }
    }
    const other = { account: 'usr_jahangir', tenant: 'shapla' };
    expect((await get('/finance/overview', other)).status).toBe(403);
  });

  it('shows a student their own account and nothing to pay with', async () => {
    const own = await ok(get('/me/fees', { account: 'usr_tahmid' }));
    expect(own).toMatchObject({ studentId: tahmid, currency: 'BDT', canPay: false, payments: [] });
    const home = await childFees();
    expect(own.dueMinor).toBe(home.dueMinor);
    expect((await get('/me/fees', jahangir)).status).toBe(403);
    expect((await get(`/me/children/${stranger}/fees`, { account: 'usr_shirin' })).status).toBe(
      404,
    );
    // The family reads what was granted, not why the office thought so.
    expect(JSON.stringify([own, home])).not.toContain('Two children of the family');
  });
});
