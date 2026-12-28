import { describe, expect, it } from 'vitest';
import type { FinanceOverview } from '@/api/types';
import { setUpMockApi } from './mock-api';
import { get } from './phase-03';
import { booksAgree, childFees, jahangir, ledger, ok, records } from './phase-08';

setUpMockApi();

describe('starting records of the accounts', () => {
  it('balance, and tell one story in invoices, payments and ledger', async () => {
    await booksAgree();
    const { accounts } = await ledger();
    for (const row of accounts.filter((item) => item.money)) {
      expect(row.balanceMinor, row.code).toBeGreaterThanOrEqual(0);
    }
  });

  it('hold something in every state a person has to deal with', () => {
    const data = records();
    expect(new Set(data.payments.map((row) => row.status))).toEqual(
      new Set(['confirmed', 'pending', 'failed']),
    );
    expect(data.financeExceptions.filter((row) => !row.resolvedAt).length).toBeGreaterThan(1);
    expect(data.concessions.filter((row) => row.status === 'requested')).toHaveLength(2);
    expect(data.refunds.map((row) => row.status).sort()).toEqual(['approved', 'requested']);
    expect(JSON.stringify(data).length).toBeLessThan(4_500_000);
  });

  it('give the family of the demo something to pay', async () => {
    const fees = await childFees();
    expect(fees.overdueMinor).toBeGreaterThan(0);
    expect(fees.canPay).toBe(true);
    const overview: FinanceOverview = await ok(get('/finance/overview', jahangir));
    expect(overview.today.cashMinor).toBeGreaterThan(0);
    expect(overview.today.onlineMinor).toBeGreaterThan(0);
  });
});
