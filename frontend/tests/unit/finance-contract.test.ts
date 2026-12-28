// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/api/query-keys';
import type { Session } from '@/api/types';
import { postFromOutside } from '@/mocks/data/ledger';
import { cacheContext } from '@/platform/access/context';
import { expectToMatch } from './contract-check';
import { read, setUpMockApi } from './mock-api';
import { get } from './phase-03';
import {
  changesNothing,
  collect,
  head,
  jahangir,
  key,
  ledger,
  openInvoices,
  records,
  shirin,
  startOnline,
  submitOnline,
  tahmid,
} from './phase-08';

setUpMockApi();

describe('answers about money follow the contract', () => {
  const lists = [
    '/finance/overview',
    '/finance/options',
    '/finance/categories',
    '/finance/structures',
    '/finance/invoices?pageSize=100',
    '/finance/students?q=tahmid',
    '/finance/payments?pageSize=100',
    '/finance/receipts?pageSize=100',
    '/finance/concessions?pageSize=100',
    '/finance/refunds?pageSize=100',
    '/finance/dues?pageSize=100',
    '/finance/reminders',
    '/finance/accounts',
    '/finance/entries?pageSize=100',
    '/finance/journals?pageSize=100',
    '/finance/settlements',
    '/finance/exceptions',
    '/finance/reports/daily',
    '/finance/reports/statement',
    '/finance/reports/concessions',
  ];
  it.each(lists)('GET %s', async (path) => {
    const answer = await get(path, jahangir);
    expect(answer.status).toBe(200);
    expectToMatch(answer.body, path.split('?')[0]!, 'get', 200);
  });

  it('for one record of every state, in the office and at home', async () => {
    const data = records();
    const one = async (path: string, template: string, caller = jahangir) => {
      const answer = await get(path, caller);
      expect(answer.status, path).toBe(200);
      expectToMatch(answer.body, template, 'get', 200);
    };
    const states = Map.groupBy(data.payments, (row) => row.status);
    for (const [row] of states.values()) {
      await one(`/finance/payments/${row!.id}`, '/finance/payments/{paymentId}');
    }
    const receipt = data.payments.find((row) => row.receipt)!.receipt!;
    await one(`/finance/receipts/${receipt.id}`, '/finance/receipts/{receiptId}');
    await one(`/finance/invoices/${data.invoices[0]!.id}`, '/finance/invoices/{invoiceId}');
    await one(`/finance/students/${tahmid}`, '/finance/students/{studentId}');
    await one('/me/fees', '/me/fees', { account: 'usr_tahmid' });
    await one(`/me/children/${tahmid}/fees`, '/me/children/{studentId}/fees', shirin);
  });

  it('for a payment from its start to the receipt', async () => {
    const [invoice] = await openInvoices();
    const started = await startOnline([invoice!.id], 10_000);
    expect(started.status).toBe(201);
    const payment = started.body;
    expectToMatch(payment, '/me/children/{studentId}/payments', 'post', 201);
    const sent = await submitOnline(payment, 'success');
    const path = '/me/children/{studentId}/payments/{paymentId}/submission';
    expectToMatch(sent.body, path, 'post', 200);
    const taken = await collect([invoice!.id], 10_000);
    expect(taken.status).toBe(201);
    expectToMatch(taken.body, '/finance/payments', 'post', 201);
  });
});

describe('the door for suppliers and salaries', () => {
  const by = { at: '2026-11-17T10:00:00+06:00', byId: 'usr_jahangir' };
  const posting = () => {
    const id = (code: string) => records().ledgerAccounts.find((row) => row.code === code)!.id;
    return {
      source: 'supplier_payment' as const,
      sourceId: 'supplier-payment-1',
      on: '2026-11-17',
      narration: { en: 'Books', bn: 'বই' },
      lines: [
        { accountId: id('2000'), debitMinor: 5_000, creditMinor: 0 },
        { accountId: id('1010'), debitMinor: 0, creditMinor: 5_000 },
      ],
    };
  };

  it('writes one balanced entry for one payment, however often it is handed over', () => {
    const data = structuredClone(records());
    const before = data.journals.length;
    const first = postFromOutside(data, posting(), by);
    const again = postFromOutside(data, posting(), by);
    expect(again).toEqual(first);
    expect(data.journals).toHaveLength(before + 1);
  });

  it('refuses a posting that does not balance', () => {
    const data = structuredClone(records());
    const before = data.journals.length;
    const wrong = posting();
    wrong.lines[0]!.debitMinor = 4_999;
    expect(() => postFromOutside(data, wrong, by)).toThrow();
    expect(data.journals).toHaveLength(before);
  });
});

describe('what the browser keeps', () => {
  it('is separate for every person, school and child', async () => {
    const people = await Promise.all([
      read('/session', jahangir),
      read('/session', head),
      read('/session', shirin),
      read('/session', { account: 'usr_tahmid' }),
      read('/session', { account: 'usr_farhana', tenant: 'shapla' }),
    ]);
    const keys = people.flatMap((session: Session) => {
      const own = queryKeys(cacheContext(session));
      return [
        own.admin.finance.overview({}),
        own.own.fees,
        own.own.childFees(tahmid),
        own.own.childFees('std_rajarbag_s001'),
        own.own.childPayment(tahmid, 'p'),
        own.own.childPayment('std_rajarbag_s001', 'p'),
      ];
    });
    expect(new Set(keys.map((item) => JSON.stringify(item))).size).toBe(keys.length);
  });

  it('never decides about money: the ledger agrees after a refused double payment', async () => {
    const [invoice] = await openInvoices();
    const body = { submissionKey: key() };
    expect((await collect([invoice!.id], invoice!.dueMinor, body)).status).toBe(201);
    const { debitMinor, creditMinor } = await changesNothing(async () => {
      expect((await collect([invoice!.id], invoice!.dueMinor)).status).toBeGreaterThanOrEqual(409);
      return ledger();
    });
    expect(debitMinor).toBe(creditMinor);
  });
});
