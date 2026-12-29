// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { IncomeStatement, JournalPage, Permission, SupplierInvoice } from '@/api/types';
import { roleTemplates } from '@/mocks/access';
import { sessionAt } from '@/mocks/fixtures/accounts';
import { workspaces } from '@/platform/navigation/workspaces';
import { navItemsFor } from '@/platform/navigation/nav-items';
import { setUpMockApi, type Caller } from './mock-api';
import { put } from './phase-03';
import { collection, openInvoices } from './phase-08';
import * as p from './phase-09';
import * as h from './phase-10';

setUpMockApi();

/*
 * Goods and salaries in one school: Phase 09 and Phase 10 write into the same ledger, take money
 * out of the same accounts and share the same people. Each has its own tests. These are about
 * what only goes wrong when both are there.
 */
const { get, head, jahangir, key, ok, post, records, selina, taka } = p;

const agree = async () => {
  await p.storeAgrees();
  await h.salariesAgree();
};
const sides = async (codes: string[]) =>
  Object.fromEntries(
    await Promise.all(codes.map(async (code) => [code, await p.balance(code)] as const)),
  );
const ofGoods = ['1200', '2000', '4200', '5200', '5210', '5220'];
const ofSalaries = ['2010', '2020', '5300'];
const statement = (caller: Caller = jahangir): Promise<IncomeStatement> =>
  ok(get('/finance/reports/statement', caller));
const amountOf = (lines: IncomeStatement['income'], code: string) =>
  lines.find((line) => line.code === code)?.amountMinor ?? 0;

/** Rights of the accounts officer without any work on payrolls. */
const holds = (permissions: Permission[]) =>
  ok(
    put(
      '/access/roles/finance',
      { version: records().roleVersions.finance ?? 1, permissions, reason: 'Agreed today' },
      h.farhana,
    ),
  );
const withoutPayroll = (more: Permission[] = []) =>
  holds([...roleTemplates.finance.filter((item) => !item.startsWith('payroll.')), ...more]);
const withPayroll = () => holds([...roleTemplates.finance]);

async function paidPayroll(people: string[], more: object = {}) {
  const run = await h.published(people);
  const payable = await h.payableOf(run.id);
  const lines = payable.lines.map(
    (line) => [line.employee.id.replace('mbr_rajarbag_', ''), line.outstandingMinor] as const,
  );
  await ok(
    h.payout(
      payable,
      lines.map(([person, amount]) => [person, amount]),
      more,
    ),
  );
  return { run, paidMinor: payable.outstandingMinor };
}

describe('one school that buys, sells and pays salaries', () => {
  it('starts with records of both that agree with one ledger', async () => {
    await agree();
    const { journals, inventory, payrollRuns } = records();
    expect(inventory.sales.length).toBeGreaterThan(0);
    expect(payrollRuns.length).toBeGreaterThan(0);
    const sources = new Set(journals.map((row) => row.source));
    for (const source of ['supplier_payment', 'store_sale', 'payroll'] as const) {
      expect(sources, source).toContain(source);
    }
    for (const list of [journals.map((row) => row.id), journals.map((row) => row.number)]) {
      expect(new Set(list).size).toBe(list.length);
    }
  });

  it('goes the whole way of both, and each leaves the accounts of the other alone', async () => {
    const start = await sides([...ofGoods, ...ofSalaries, '1000', '1010']);
    const before = await statement();

    const { invoice } = await p.bought(p.maths, 60, 138);
    const owed = 60 * taka(138);
    expect(invoice.approvedMinor).toBe(owed);
    expect(await sides(ofSalaries)).toEqual(await pick(start, ofSalaries));
    await agree();

    // The payroll is approved between the invoice and its payment.
    const run = await h.published(['nasrin', 'sadia']);
    const goods = await sides(ofGoods);
    expect(goods['2000']).toBe(start['2000']! + owed);
    const payable = await h.payableOf(run.id);
    await agree();

    const paid = await ok(p.pay(invoice, owed));
    expect(paid.status).toBe('paid');
    await ok(
      h.payout(
        payable,
        payable.lines.map((line) => [
          line.employee.id.replace('mbr_rajarbag_', ''),
          line.outstandingMinor,
        ]),
      ),
    );
    expect(await p.balance('1010')).toBe(start['1010']! - owed - payable.outstandingMinor);
    expect(await p.balance('2000')).toBe(start['2000']);
    expect(await p.balance('2010')).toBe(start['2010']);
    await agree();

    const sold = await ok(p.sell(p.maths, 3), 201);
    const asked = await ok(p.giveBack(sold, 1), 201);
    await ok(p.decide(`/store/returns/${asked.id}`, asked.version));
    expect(await p.balance('1000')).toBe(start['1000']! + sold.totalMinor - taka(180));
    await agree();

    // The statement holds both, and its result is what is left of all of them.
    const after = await statement();
    const sales = amountOf(after.income, '4200') - amountOf(before.income, '4200');
    const cost = amountOf(after.expenses, '5200') - amountOf(before.expenses, '5200');
    const salaries = amountOf(after.expenses, '5300') - amountOf(before.expenses, '5300');
    expect(sales).toBe(2 * taka(180));
    expect(cost).toBeGreaterThan(0);
    expect(salaries).toBe((await p.balance('5300')) - start['5300']!);
    expect(after.netMinor - before.netMinor).toBe(sales - cost - salaries);
  }, 60_000);

  it('numbers the payments to suppliers and to staff separately', async () => {
    const { invoice } = await p.bought();
    const last = () => p.store().payments.at(-1)!.number;
    await ok(p.pay(invoice, taka(100)));
    const first = Number(last().split('-').at(-1));
    await paidPayroll(['nasrin']);
    await ok(p.pay(await p.invoiceOf(invoice.id), taka(100)));
    // A gap would tell a reader of supplier payments when salaries were paid.
    expect(Number(last().split('-').at(-1))).toBe(first + 1);
    const numbers = [
      ...p.store().payments.map((row) => row.number),
      ...records().payrollPayouts.map((row) => row.number),
    ];
    expect(new Set(numbers).size).toBe(numbers.length);
  }, 60_000);

  it('takes no more out of one account than both kinds of payment leave in it', async () => {
    const { invoice } = await p.bought(p.maths, 1_000, 138);
    const run = await h.published(['nasrin']);
    const payable = await h.payableOf(run.id);
    // Everything but one taka less than the salary goes away first.
    const left = payable.outstandingMinor - taka(1);
    const account = (code: string) => records().ledgerAccounts.find((row) => row.code === code)!.id;
    const move = {
      on: '2026-11-17',
      narration: 'Cash for the office',
      lines: [
        { accountId: account('1000'), debitMinor: 0, creditMinor: 0 },
        { accountId: account('1010'), debitMinor: 0, creditMinor: 0 },
      ],
      submissionKey: key(),
    };
    move.lines[0]!.debitMinor = move.lines[1]!.creditMinor = (await p.balance('1010')) - left;
    await ok(post('/finance/journals', move, jahangir), 201);
    const refused = await p.changesNothing(() =>
      h.payout(payable, [['nasrin', payable.outstandingMinor]]),
    );
    expect(refused.status).toBe(409);
    expect(refused.body.fields).toEqual({ moneyAccountId: 'not_enough_money' });
    const supplier = await p.changesNothing(() => p.pay(invoice, left + 1));
    expect(supplier.status).toBe(409);
    expect(supplier.body.fields).toEqual({ amountMinor: 'not_enough_money' });
    await ok(p.pay(invoice, left));
    expect(await p.balance('1010')).toBe(0);
    await agree();
  }, 60_000);
});

const pick = async (from: Record<string, number>, codes: string[]) =>
  Object.fromEntries(codes.map((code) => [code, from[code]!]));

describe('the same request twice', () => {
  it('counts once, for goods and for salaries', async () => {
    const { invoice } = await p.bought();
    const run = await h.published(['nasrin']);
    const payable = await h.payableOf(run.id);
    const sold = await ok(p.sell(p.book, 2), 201);
    const asked = await ok(p.giveBack(sold, 1), 201);
    const same = { submissionKey: key(), reference: 'ONCE-1' };
    const payoutKey = key();
    const requests: [string, () => Promise<{ status: number; body: { id?: string } }>][] = [
      ['supplier payment', () => p.pay(invoice, taka(500), jahangir, same)],
      [
        'payout',
        () => h.payout(payable, [['nasrin', taka(500)]], { ...same, submissionKey: payoutKey }),
      ],
      [
        'refund',
        () => {
          const body = { version: asked.version, submissionKey: asked.id.padEnd(36, '0') };
          return post(
            `/store/returns/${asked.id}/decision`,
            { ...body, decision: 'approved', note: '' },
            head,
          );
        },
      ],
    ];
    for (const [name, send] of requests) {
      const count = records().journals.length;
      const first = await send();
      expect(first.status, name).toBeLessThan(300);
      const posted = records().journals.length;
      expect(posted, name).toBeGreaterThan(count);
      const second = await p.changesNothing(send);
      expect(second.status, name).toBeLessThan(300);
      expect(records().journals.length, name).toBe(posted);
    }
    // An older page with a key of its own does not pay a second time either.
    expect((await p.changesNothing(() => p.pay(invoice, taka(500)))).status).toBe(409);
    expect((await p.changesNothing(() => h.payout(payable, [['nasrin', taka(500)]]))).status).toBe(
      409,
    );
    await agree();
  }, 60_000);
});

/** What the pages about goods and money answer to the accounts office. */
const pages = [
  '/finance/accounts',
  '/finance/journals?pageSize=100',
  '/finance/journals?source=payroll',
  '/finance/reports/statement',
  '/finance/overview',
  '/procurement/invoices?pageSize=100',
  '/procurement/suppliers?pageSize=100',
  '/procurement/report',
  '/store/report',
  '/store/sales?pageSize=100',
];

describe('salaries stay private beside the stores', () => {
  it('no answer about goods or money changes with the pay of one person', async () => {
    await withoutPayroll();
    const read = async () => {
      const answers: Record<string, unknown> = {};
      for (const path of pages) answers[path] = await ok(get(path, jahangir));
      return JSON.stringify(answers);
    };
    const before = await read();
    await withPayroll();
    await paidPayroll(['nasrin']);
    await withoutPayroll();
    expect(await read()).toBe(before);
    // What was bought and sold is still all there.
    const list: JournalPage = await ok(get('/finance/journals?source=store_sale', jahangir));
    expect(list.items.length).toBeGreaterThan(0);
    expect(amountOf((await statement()).income, '4200')).toBe(await p.balance('4200'));
  }, 60_000);

  it('neither the store nor HR reads the work of the other', async () => {
    const [run] = records().payrollRuns;
    for (const path of ['/hr/employees', '/payroll/runs', `/payroll/payables/${run!.id}`]) {
      expect((await get(path, selina)).status, path).toBe(403);
    }
    for (const path of ['/inventory/items', '/procurement/orders', '/store/sales']) {
      expect((await get(path, h.anis)).status, path).toBe(403);
    }
    for (const caller of [selina, h.anis]) {
      expect((await get('/finance/journals', caller)).status).toBe(403);
    }
  });

  it('everybody who works here has a portal of their own, also in the store', async () => {
    const own = await ok(get('/me/staff', selina));
    expect(own.employee.id).toBe(h.staffId('selina'));
    for (const role of ['inventory', 'procurement', 'cashier'] as const) {
      expect(roleTemplates[role], role).toContain('staff.self');
    }
  });
});

describe('paying out of an account that is not seen in full', () => {
  const account = (code: string) => records().ledgerAccounts.find((row) => row.code === code)!.id;
  const spend = (code: string, amountMinor: number) => {
    const { id } = records().ledgerAccounts.find((row) => row.type === 'expense' && !row.system)!;
    return post(
      '/finance/entries',
      {
        kind: 'expense',
        accountId: id,
        moneyAccountId: account(code),
        amountMinor,
        on: '2026-11-17',
        reference: key(),
        party: 'Paper shop',
        note: '',
        submissionKey: key(),
      },
      jahangir,
    );
  };
  const journal = (code: string, amountMinor: number) =>
    post(
      '/finance/journals',
      {
        on: '2026-11-17',
        narration: 'Moved',
        lines: [
          {
            accountId: account(code === '1010' ? '1000' : '1010'),
            debitMinor: amountMinor,
            creditMinor: 0,
          },
          { accountId: account(code), debitMinor: 0, creditMinor: amountMinor },
        ],
        submissionKey: key(),
      },
      jahangir,
    );
  let invoice: SupplierInvoice;
  beforeEach(async () => {
    ({ invoice } = await p.bought(p.maths, 1_000, 138));
  });

  it('gets one answer for every amount, before and after more salaries are paid', async () => {
    await withoutPayroll();
    const answers = async () => {
      const all: unknown[] = [];
      for (const amount of [1, taka(1_000), 99_999_999_99]) {
        for (const send of [() => spend('1010', amount), () => journal('1010', amount)]) {
          const { status, body } = await p.changesNothing(send);
          all.push([status, body.fields]);
        }
      }
      for (const amount of [1, taka(1_000), invoice.dueMinor]) {
        const { status, body } = await p.changesNothing(() => p.pay(invoice, amount));
        all.push([status, body.fields]);
      }
      return all;
    };
    const first = await answers();
    for (const [index, [status, fields]] of (first as [number, object][]).entries()) {
      expect(status, String(index)).toBe(409);
      expect(Object.values(fields), String(index)).toEqual(['balance_hidden']);
    }
    await withPayroll();
    await paidPayroll(['nasrin']);
    await withoutPayroll();
    expect(await answers()).toEqual(first);
  }, 60_000);

  it('holds for turning an entry round and for a refund of the shop', async () => {
    const income = records().ledgerAccounts.find((row) => row.type === 'income' && !row.system)!;
    const entry = await ok(
      post(
        '/finance/entries',
        {
          kind: 'income',
          accountId: income.id,
          moneyAccountId: account('1010'),
          amountMinor: taka(50),
          on: '2026-11-17',
          reference: 'RENT-1',
          party: 'Hall',
          note: '',
          submissionKey: key(),
        },
        jahangir,
      ),
      201,
    );
    await withoutPayroll(['store.authorize', 'store.report']);
    const turned = await p.changesNothing(() =>
      post(
        `/finance/journals/${entry.journalId}/reversal`,
        { reason: 'Wrong', submissionKey: key() },
        jahangir,
      ),
    );
    expect([turned.status, turned.body.fields]).toEqual([409, { status: 'balance_hidden' }]);

    const sold = await ok(p.sell(p.book, 2, { method: 'bank', receivedMinor: null }), 201);
    const done = await confirmed(sold);
    const asked = await ok(p.giveBack(done, 1), 201);
    const path = `/store/returns/${asked.id}`;
    const refund = await p.changesNothing(() =>
      p.decide(path, asked.version, 'approved', jahangir),
    );
    expect([refund.status, refund.body.fields]).toEqual([409, { amountMinor: 'balance_hidden' }]);
    // Somebody who sees the whole account does it.
    await ok(p.decide(path, asked.version));
    await withPayroll();
    await agree();
  }, 60_000);

  it('stays possible where nothing is hidden, and there the money still has to be there', async () => {
    await withoutPayroll();
    const cash = await p.balance('1000');
    const refused = await p.changesNothing(() => spend('1000', cash + 1));
    expect([refused.status, refused.body.fields]).toEqual([
      409,
      { amountMinor: 'not_enough_money' },
    ]);
    await ok(spend('1000', cash), 201);
    expect(await p.balance('1000')).toBe(0);
    // Money may always come in, whatever the account.
    const [open] = await openInvoices();
    await ok(post('/finance/payments', collection([open!.id], taka(10)), jahangir), 201);
  }, 60_000);

  it('changes nothing for whoever pays salaries, and salaries out of cash hide the cash', async () => {
    const bank = await p.balance('1010');
    const refused = await p.changesNothing(() => spend('1010', bank + 1));
    expect(refused.body.fields).toEqual({ amountMinor: 'not_enough_money' });
    await ok(spend('1010', taka(10)), 201);
    await ok(journal('1010', taka(200_000)), 201);
    await paidPayroll(['nasrin'], { moneyAccountId: account('1000') });
    await withoutPayroll();
    expect((await spend('1000', 1)).body.fields).toEqual({ amountMinor: 'balance_hidden' });
    await withPayroll();
    await agree();
  }, 60_000);
});

/** The simulated terminal says yes. */
async function confirmed(sale: { id: string; version: number; status: string }) {
  if (sale.status === 'completed') return sale as never;
  return ok(p.step(`/store/sales/${sale.id}/payment`, sale.version, { outcome: 'paid' })) as never;
}

describe('schools beside each other', () => {
  it('share neither goods nor salaries', async () => {
    const { invoice } = await p.bought();
    const { run } = await paidPayroll(['nasrin']);
    const other = JSON.stringify(records('meghna').journals);
    expect(other).not.toContain('rajarbag');
    const away = { account: 'usr_farhana', tenant: 'meghna' };
    for (const path of [
      `/procurement/invoices/${invoice.id}`,
      `/payroll/runs/${run.id}`,
      `/payroll/payables/${run.id}`,
      `/hr/employees/${h.staffId('nasrin')}`,
      `/store/sales/${p.store().sales[0]!.id}`,
    ]) {
      expect([401, 403, 404], path).toContain((await get(path, away)).status);
    }
    expect(records('meghna').payrollPayouts).toEqual([]);
    expect(records('meghna').inventory.payments).toEqual([]);
  }, 60_000);
});

describe('the menus', () => {
  const keysOf = (account: string, slug: string) => {
    const session = sessionAt('rajarbag', account)!;
    const workspace = workspaces.find((row) => row.slug === slug)!;
    return navItemsFor(workspace, session).map((item) => item.key);
  };

  it('show the store keeper goods and own work, and HR people and payroll', () => {
    const store = keysOf('usr_selina', 'inventory');
    expect(store).toEqual(expect.arrayContaining(['stock_items', 'store_sell', 'my_work']));
    expect(store.filter((item) => /^(hr_|payroll|finance)/.test(item))).toEqual([]);
    const hr = keysOf('usr_anis', 'hr');
    expect(hr).toEqual(expect.arrayContaining(['hr_employees', 'hr_payroll', 'my_work']));
    expect(hr.filter((item) => /^(stock_|store_|purchase|supplier)/.test(item))).toEqual([]);
  });

  it('give leadership both approvals and accounts both kinds of payment', () => {
    for (const [account, slug] of [
      ['usr_farhana', 'admin'],
      ['usr_mahbub', 'leadership'],
    ] as const) {
      expect(keysOf(account, slug)).toEqual(
        expect.arrayContaining(['inventory_approvals', 'payroll_approvals']),
      );
    }
    expect(keysOf('usr_jahangir', 'finance')).toEqual(
      expect.arrayContaining(['finance_payables', 'finance_salaries']),
    );
  });
});
