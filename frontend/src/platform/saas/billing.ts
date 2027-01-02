import type {
  PlatformBillingModel,
  PlatformInterval,
  PlatformInvoiceLine,
  PlatformInvoiceStatus,
  PlatformPlan,
  PlatformPlanPrice,
  PlatformSubscriptionStatus,
  PlatformTenantState,
  PlatformTerms,
} from '@/api/types';
import { addMonths } from '../assets/value';
import { percentOf, sumOf } from '../finance/money';

export const monthsIn: Record<PlatformInterval, number> = { monthly: 1, yearly: 12 };

/** The days after which an invoice is overdue, and how early the next one can be issued. */
export const daysToPay = 15;
export const renewalDays = 15;

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The period with this number, counted from the day the subscription began. Always counted from that
 * day and never from the period before, so a subscription of 31 January does not drift to the 28th.
 */
export function periodOf(anchorOn: string, interval: PlatformInterval, number: number) {
  const months = monthsIn[interval];
  const start = addMonths(anchorOn, (number - 1) * months);
  const next = addMonths(anchorOn, number * months);
  return { start, next, end: addDays(next, -1) };
}

export const priceIn = (plan: Pick<PlatformPlan, 'prices'>, currency: string) =>
  plan.prices.find((price) => price.currency === currency);

const listPrice = (price: PlatformPlanPrice | undefined, interval: PlatformInterval) =>
  (interval === 'monthly' ? price?.monthlyMinor : price?.yearlyMinor) ?? null;

/** The agreed price, or else the one of the plan. Null when the plan offers none. */
export const unitPrice = (
  plan: Pick<PlatformPlan, 'prices'>,
  terms: Pick<PlatformTerms, 'currency' | 'interval' | 'contractPriceMinor'>,
) => terms.contractPriceMinor ?? listPrice(priceIn(plan, terms.currency), terms.interval);

/** How often the price is charged: once, or for every active student and at least the minimum. */
export const billedQuantity = (
  plan: { model: PlatformBillingModel; minimumStudents: number },
  activeStudents: number,
) => (plan.model === 'fixed' ? 1 : Math.max(activeStudents, plan.minimumStudents));

export const discountCounts = (
  terms: Pick<PlatformTerms, 'discountPercent' | 'discountUntil'>,
  periodStart: string,
) =>
  terms.discountPercent > 0 && (terms.discountUntil === null || periodStart <= terms.discountUntil);

interface Period {
  plan: Pick<PlatformPlan, 'prices' | 'model' | 'minimumStudents'>;
  terms: PlatformTerms;
  activeStudents: number;
  periodStart: string;
  /** What the period that ends used above its allowance, at the prices of that period. */
  overage?: { ai: number; sms: number; aiMinor: number; smsMinor: number };
}

/**
 * The lines of one invoice: the coming period in advance, less the discount, and what the ended
 * period used above its allowance. A discount never covers usage.
 */
export function invoiceLines(period: Period): PlatformInvoiceLine[] {
  const { plan, terms, activeStudents, periodStart, overage } = period;
  const quantity = billedQuantity(plan, activeStudents);
  const unitMinor = unitPrice(plan, terms) ?? 0;
  const base = quantity * unitMinor;
  const lines: PlatformInvoiceLine[] = [{ kind: 'base', quantity, unitMinor, amountMinor: base }];
  if (discountCounts(terms, periodStart)) {
    const amountMinor = -percentOf(base, terms.discountPercent);
    lines.push({ kind: 'discount', quantity: terms.discountPercent, unitMinor: 0, amountMinor });
  }
  for (const kind of ['ai', 'sms'] as const) {
    const units = overage?.[kind] ?? 0;
    if (units === 0) continue;
    const each = overage![`${kind}Minor`];
    lines.push({
      kind: `${kind}_overage`,
      quantity: units,
      unitMinor: each,
      amountMinor: units * each,
    });
  }
  return lines;
}

export const totalOf = (lines: readonly PlatformInvoiceLine[]) =>
  sumOf(lines, (line) => line.amountMinor);

/** What a subscription brings in a month. A year counts as a twelfth, and usage does not count. */
export function monthlyRevenue(period: Omit<Period, 'overage'>) {
  const total = totalOf(invoiceLines(period));
  const months = monthsIn[period.terms.interval];
  return Math.floor((total + months / 2) / months);
}

export function invoiceStatus(
  invoice: { dueOn: string; voidReason: string; totalMinor: number; paidMinor: number },
  today: string,
): PlatformInvoiceStatus {
  if (invoice.voidReason) return 'void';
  if (invoice.paidMinor >= invoice.totalMinor) return 'paid';
  return invoice.dueOn < today ? 'overdue' : 'open';
}

/** Follows from the institution and its invoices, so the two can never disagree. */
export function subscriptionStatus(
  state: PlatformTenantState,
  anyOverdue: boolean,
): PlatformSubscriptionStatus {
  if (state === 'trial') return 'trialing';
  if (state === 'suspended') return 'paused';
  if (state === 'archived') return 'ended';
  return anyOverdue ? 'past_due' : 'active';
}
