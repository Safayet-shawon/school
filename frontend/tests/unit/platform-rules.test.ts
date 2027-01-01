import { describe, expect, it } from 'vitest';
import type { PlatformAllowance, PlatformPlan, PlatformTerms } from '@/api/types';
import { coversReach, lacksView, platformPermissions } from '@/platform/saas/access';
import {
  billedQuantity,
  invoiceLines,
  invoiceStatus,
  monthlyRevenue,
  periodOf,
  subscriptionStatus,
  totalOf,
  unitPrice,
} from '@/platform/saas/billing';
import { nextStates } from '@/platform/saas/lifecycle';
import { fitsLimit, meterOf } from '@/platform/saas/usage';

const plan: Pick<PlatformPlan, 'prices' | 'model' | 'minimumStudents'> = {
  model: 'per_student',
  minimumStudents: 300,
  prices: [
    {
      currency: 'BDT',
      monthlyMinor: 4_500,
      yearlyMinor: null,
      aiOverageMinor: 200,
      smsOverageMinor: 50,
    },
  ],
};
const terms: PlatformTerms = {
  planId: 'p',
  currency: 'BDT',
  interval: 'monthly',
  contractPriceMinor: null,
  discountPercent: 0,
  discountUntil: null,
  autoRenew: true,
  allowance: null,
};

describe('subscription prices', () => {
  it('charges each active student, and at least the minimum', () => {
    expect(billedQuantity(plan, 820)).toBe(820);
    expect(billedQuantity(plan, 120)).toBe(300);
    expect(billedQuantity({ ...plan, model: 'fixed' }, 820)).toBe(1);
    const lines = invoiceLines({ plan, terms, activeStudents: 820, periodStart: '2026-11-01' });
    expect(totalOf(lines)).toBe(820 * 4_500);
  });

  it('puts the price of the contract before the one of the plan', () => {
    expect(unitPrice(plan, { ...terms, contractPriceMinor: 3_800 })).toBe(3_800);
    expect(unitPrice(plan, terms)).toBe(4_500);
    expect(unitPrice(plan, { ...terms, interval: 'yearly' })).toBeNull();
    expect(unitPrice(plan, { ...terms, currency: 'USD' })).toBeNull();
  });

  it('takes the discount off the base and never off usage, until its last day', () => {
    const period = {
      plan,
      terms: { ...terms, discountPercent: 15, discountUntil: '2026-11-01' },
      activeStudents: 333,
      overage: { ai: 7, sms: 0, aiMinor: 200, smsMinor: 50 },
    };
    const base = 333 * 4_500;
    const lines = invoiceLines({ ...period, periodStart: '2026-11-01' });
    expect(lines.map((line) => line.kind)).toEqual(['base', 'discount', 'ai_overage']);
    // 224,775 exactly; half a unit would count as one.
    expect(totalOf(lines)).toBe(base - 224_775 + 1_400);
    expect(totalOf(invoiceLines({ ...period, periodStart: '2026-11-02' }))).toBe(base + 1_400);
  });

  it('counts a year as twelve months of revenue', () => {
    const yearly: typeof terms = { ...terms, interval: 'yearly', contractPriceMinor: 1_000 };
    expect(
      monthlyRevenue({ plan, terms: yearly, activeStudents: 300, periodStart: '2026-11-01' }),
    ).toBe(25_000);
  });

  it('counts periods from the first day, so the end of a month never drifts', () => {
    expect(periodOf('2026-01-31', 'monthly', 2)).toEqual({
      start: '2026-02-28',
      next: '2026-03-31',
      end: '2026-03-30',
    });
    expect(periodOf('2024-02-29', 'yearly', 2).start).toBe('2025-02-28');
    expect(periodOf('2024-02-29', 'yearly', 5).start).toBe('2028-02-29');
  });

  it('works out the status of invoices and subscriptions', () => {
    const invoice = { dueOn: '2026-11-17', voidReason: '', totalMinor: 100, paidMinor: 0 };
    expect(invoiceStatus(invoice, '2026-11-17')).toBe('open');
    expect(invoiceStatus(invoice, '2026-11-18')).toBe('overdue');
    expect(invoiceStatus({ ...invoice, paidMinor: 100 }, '2026-11-18')).toBe('paid');
    expect(invoiceStatus({ ...invoice, voidReason: 'x' }, '2026-11-18')).toBe('void');
    expect(subscriptionStatus('active', true)).toBe('past_due');
    expect(subscriptionStatus('suspended', true)).toBe('paused');
    expect(subscriptionStatus('trial', false)).toBe('trialing');
  });
});

describe('metered usage', () => {
  const allowance: PlatformAllowance = {
    aiIncluded: 100,
    aiLimit: 150,
    smsIncluded: 100,
    smsLimit: null,
  };
  it('tells when it comes near, goes over and is blocked', () => {
    const state = (used: number) => meterOf('ai', used, allowance, 1).state;
    expect([0, 79, 80, 100, 101, 149, 150].map(state)).toEqual([
      'normal',
      'normal',
      'near',
      'near',
      'over',
      'over',
      'blocked',
    ]);
    expect(meterOf('sms', 5_000, allowance, 1)).toMatchObject({ state: 'over', overage: 4_900 });
    expect(meterOf('ai', 1_000, allowance, 12)).toMatchObject({ included: 1_200, limit: 1_800 });
  });
  it('allows exactly the limit and not one more', () => {
    expect(fitsLimit({ used: 140, limit: 150 }, 10)).toBe(true);
    expect(fitsLimit({ used: 140, limit: 150 }, 11)).toBe(false);
    expect(fitsLimit({ used: 140, limit: null }, 1_000_000)).toBe(true);
  });
});

describe('the states of an institution', () => {
  it('lead through a suspension to the archive and back, and never to a removal', () => {
    expect(nextStates('active')).toEqual(['suspended']);
    expect(nextStates('archived')).toEqual(['suspended']);
    expect(nextStates('suspended')).toEqual(['active', 'archived']);
  });
});

describe('the rights of operators', () => {
  it('cannot be given by somebody who has less', () => {
    const own = { permissions: ['platform.support.view'] as const, tenantIds: ['a'] };
    expect(coversReach(own, { permissions: ['platform.support.view'], tenantIds: ['a'] })).toBe(
      true,
    );
    expect(coversReach(own, { permissions: ['platform.support.view'], tenantIds: null })).toBe(
      false,
    );
    expect(coversReach(own, { permissions: ['platform.audit.view'], tenantIds: ['a'] })).toBe(
      false,
    );
    expect(coversReach({ permissions: platformPermissions, tenantIds: null }, own)).toBe(true);
  });
  it('need to see what they change', () => {
    expect(lacksView(['platform.billing.manage'])).toBe(true);
    expect(lacksView(['platform.billing.view', 'platform.billing.manage'])).toBe(false);
  });
});
