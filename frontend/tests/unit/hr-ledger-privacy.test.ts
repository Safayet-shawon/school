// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { JournalPage, Permission } from '@/api/types';
import { roleTemplates } from '@/mocks/access';
import { setUpMockApi, type Caller } from './mock-api';
import { get, post, put } from './phase-03';
import {
  approved,
  changesNothing,
  farhana,
  jahangir,
  key,
  mahbub,
  ok,
  payableOf,
  payout,
  published,
  records,
  runStep,
  salariesAgree,
  salaryJournals,
} from './phase-10';

setUpMockApi();

/**
 * A payroll about one person is that person's pay. Here the accounts officer keeps the work of
 * Phase 08 and loses the payroll, the way a school would set up a second person in the office.
 */
const officer = jahangir;
const payrollWork = ['payroll.prepare', 'payroll.approve', 'payroll.disburse'];
const holds = (permissions: Permission[]) =>
  ok(
    put(
      '/access/roles/finance',
      {
        version: records().roleVersions.finance ?? 1,
        permissions,
        reason: 'Agreed today',
      },
      farhana,
    ),
  );
const withoutPayroll = () =>
  holds(roleTemplates.finance.filter((permission) => !payrollWork.includes(permission)));

const month = 'yearId=&month=2026-10';
const payrollAccounts = () =>
  ['2010', '2020', '5300', '1010'].map(
    (code) => records().ledgerAccounts.find((row) => row.code === code)!.id,
  );
const pages = () => [
  '/finance/accounts',
  '/finance/journals?pageSize=100',
  '/finance/journals?pageSize=100&page=2',
  '/finance/journals?source=payroll&pageSize=100',
  '/finance/journals?source=reversal&pageSize=100',
  '/finance/journals?q=salar&pageSize=100',
  '/finance/journals?q=PAY&pageSize=100',
  '/finance/journals?from=2026-10-31&to=2026-10-31&pageSize=100',
  ...payrollAccounts().map((id) => `/finance/journals?accountId=${id}&pageSize=100`),
  '/finance/reports/statement',
  '/finance/reports/statement?month=2026-10',
  '/finance/reports/daily?on=2026-11-17',
  '/finance/reports/concessions',
  '/finance/overview',
  `/finance/overview?${month}`,
  '/finance/entries?pageSize=100',
  '/finance/settlements?pageSize=100',
  '/finance/exceptions?pageSize=100',
  '/finance/options',
  '/procurement/invoices?pageSize=100',
  '/procurement/payable-adjustments?pageSize=100',
  '/procurement/report',
  '/store/sales?pageSize=100',
  '/store/report',
];
const files: [string, object][] = [
  ['ledger', {}],
  ['ledger', { source: 'payroll' }],
  ['ledger', { q: 'salar' }],
  ['statement', {}],
  ['statement', { month: '2026-10' }],
  ['daily', { on: '2026-11-17' }],
  ['payments', {}],
  ['invoices', {}],
  ['dues', {}],
  ['refunds', {}],
  ['concessions', {}],
];
const file = (report: string, filters: object, caller: Caller = officer) =>
  ok(post('/finance/exports', { report, filters }, caller), 201);

/** Everything the office can read about money, word for word. */
async function everythingRead() {
  const read: Record<string, string> = {};
  for (const path of pages()) read[path] = JSON.stringify(await ok(get(path, officer)));
  for (const [report, filters] of files) {
    read[`${report} ${JSON.stringify(filters)}`] = JSON.stringify(await file(report, filters));
  }
  return read;
}

describe('the books without a payroll permission', () => {
  beforeEach(withoutPayroll);

  it('are the same before and after the pay of one person', async () => {
    const before = await everythingRead();
    const run = await published(['nasrin']);
    expect(await everythingRead(), 'after the approval').toEqual(before);

    // The permission is given back for the payout alone, and taken away again.
    await holds([...roleTemplates.finance]);
    const payable = await payableOf(run.id);
    await ok(payout(payable, [['nasrin', payable.outstandingMinor]]));
    await withoutPayroll();
    expect(await everythingRead(), 'after the payout').toEqual(before);
    await holds([...roleTemplates.finance]);
    await salariesAgree();
  }, 120_000);

  it('are the same before and after an approval is turned round', async () => {
    const before = await everythingRead();
    const run = await approved(['nasrin']);
    await ok(runStep(run, 'reversal', { reason: 'Wrong month' }, farhana));
    expect(salaryJournals().some((row) => row.sourceId === `payroll:${run.id}:reversal`)).toBe(
      true,
    );
    expect(await everythingRead()).toEqual(before);
  }, 120_000);

  it('hold no payroll entry, number, reference or amount', async () => {
    const run = await approved(['nasrin']);
    const entry = salaryJournals().find((row) => row.sourceId === `payroll:${run.id}:accrual`)!;
    // A fee can be as large as a deduction by chance. Only amounts nobody else has prove a leak.
    const others = new Set(
      records()
        .journals.filter((row) => row.source !== 'payroll')
        .flatMap((row) => row.lines.map((line) => line.debitMinor + line.creditMinor)),
    );
    const amounts = entry.lines
      .map((line) => line.debitMinor + line.creditMinor)
      .filter((amount) => !others.has(amount));
    expect(amounts.length).toBeGreaterThanOrEqual(2);
    for (const [where, text] of Object.entries(await everythingRead())) {
      for (const secret of [entry.id, entry.sourceId, run.reference]) {
        expect(text, where).not.toContain(secret);
      }
      for (const amount of amounts) expect(text, where).not.toContain(`Minor":${amount},`);
    }
    const list: JournalPage = await ok(get('/finance/journals?source=payroll', officer));
    expect(list).toMatchObject({ items: [], payrollIncluded: false });
    expect(list.pageInfo.total).toBe(0);
  }, 60_000);

  it('still balance, and say that payroll is missing', async () => {
    await approved(['nasrin']);
    const accounts = await ok(get('/finance/accounts', officer));
    expect(accounts.debitMinor).toBe(accounts.creditMinor);
    expect(accounts.payrollIncluded).toBe(false);
    for (const code of ['2010', '2020', '5300']) {
      const row = accounts.accounts.find((item: { code: string }) => item.code === code);
      expect(row, code).toMatchObject({ debitMinor: 0, creditMinor: 0, balanceMinor: 0 });
    }
    const statement = await ok(get('/finance/reports/statement', officer));
    expect(statement.payrollIncluded).toBe(false);
    expect(statement.netMinor).toBe(statement.incomeMinor - statement.expenseMinor);
    expect((await ok(get('/finance/overview', officer))).ledger.payrollIncluded).toBe(false);
    for (const report of ['ledger', 'statement']) {
      expect((await file(report, {})).rows.at(-1)[0]).toBe('Payroll is not included');
    }
  });

  it('do not say whether a payroll entry exists', async () => {
    await approved(['nasrin']);
    const [entry] = salaryJournals();
    const body = { reason: 'Trying', submissionKey: key() };
    const known = await changesNothing(() =>
      post(`/finance/journals/${entry!.id}/reversal`, body, officer),
    );
    const unknown = await post('/finance/journals/jv_nowhere/reversal', body, officer);
    expect(known.status).toBe(404);
    expect(known.body).toEqual(unknown.body);
    for (const path of ['/payroll/payables', '/payroll/runs']) {
      expect((await get(path, officer)).status, path).toBe(403);
    }
  });

  it('let the rest of the accounts work go on', async () => {
    const data = records();
    const account = (code: string) => data.ledgerAccounts.find((row) => row.code === code)!.id;
    const expense = data.ledgerAccounts.find((row) => row.type === 'expense' && !row.system)!;
    const income = data.ledgerAccounts.find((row) => row.type === 'income' && !row.system)!;
    const send = (kind: 'income' | 'expense', code: string, reference: string) =>
      post(
        '/finance/entries',
        {
          kind,
          accountId: (kind === 'income' ? income : expense).id,
          moneyAccountId: account(code),
          amountMinor: 10_000,
          on: '2026-11-17',
          reference,
          party: 'Paper shop',
          note: '',
          submissionKey: key(),
        },
        officer,
      );
    // Out of the cash, which no salary was paid from, and into every account.
    for (const [kind, code, reference] of [
      ['expense', '1000', 'BILL-77'],
      ['income', '1010', 'RENT-77'],
    ] as const) {
      const entry = await ok(send(kind, code, reference), 201);
      const list: JournalPage = await ok(get(`/finance/journals?q=${reference}`, officer));
      expect(list.items.map((row) => row.id)).toEqual([entry.journalId]);
    }
    // Not out of the bank: how much is left there would tell what the salaries were.
    const refused = await send('expense', '1010', 'BILL-78');
    expect([refused.status, refused.body.fields]).toEqual([409, { amountMinor: 'balance_hidden' }]);
  });
});

describe('who reads the whole ledger', () => {
  const whole = async (caller: Caller) => {
    const { accounts, payrollIncluded } = await ok(get('/finance/accounts', caller));
    const list: JournalPage = await ok(
      get('/finance/journals?source=payroll&pageSize=100', caller),
    );
    return { accounts, payrollIncluded, ids: list.items.map((row) => row.id).sort() };
  };

  it('is whoever works with payrolls, with correct totals', async () => {
    await approved(['nasrin']);
    const wanted = salaryJournals()
      .map((row) => row.id)
      .sort();
    for (const caller of [jahangir, mahbub, farhana]) {
      const { accounts, payrollIncluded, ids } = await whole(caller);
      expect(payrollIncluded).toBe(true);
      expect(ids).toEqual(wanted);
      const expense = salaryJournals()
        .flatMap((row) => row.lines)
        .filter((line) => line.accountId === payrollAccounts()[2])
        .reduce((sum, line) => sum + line.debitMinor - line.creditMinor, 0);
      const row = accounts.find((item: { code: string }) => item.code === '5300');
      expect(row.balanceMinor).toBe(expense);
    }
    const { rows } = await file('ledger', { source: 'payroll' });
    expect(rows).toHaveLength(salaryJournals().flatMap((row) => row.lines).length);
    await salariesAgree();
  });

  it.each(payrollWork)('needs one of them, and %s is enough', async (permission) => {
    await holds(['notices.view', 'finance.view', permission as Permission]);
    expect((await whole(officer)).payrollIncluded).toBe(true);
  });

  it('is nobody who only knows salaries or staff', async () => {
    await holds([
      'notices.view',
      'finance.view',
      'employees.view',
      'staff_attendance.view',
      'salaries.view',
    ]);
    expect(await whole(officer)).toMatchObject({ payrollIncluded: false, ids: [] });
  });

  it('is nobody without the books', async () => {
    await holds(['notices.view', 'payroll.disburse']);
    for (const path of ['/finance/journals?source=payroll', '/finance/accounts']) {
      expect((await get(path, officer)).status, path).toBe(403);
    }
  });
});
