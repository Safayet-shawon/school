import {
  addDays,
  daysToPay,
  type invoiceLines,
  periodOf,
  priceIn,
  totalOf,
} from '@/platform/saas/billing';
import { newId, note, type Desk } from './desk';
import type { InvoiceRow, SubscriptionRow, TenantRow } from './types';
import { nextLines, periodsOf, planById } from './views';

const invoiceNumber = (count: number) => `ZS-INV-${String(count).padStart(5, '0')}`;

/** Begins a period: its invoice is issued, and what counts until the next one is written down. */
function begin(
  desk: Desk,
  tenant: TenantRow,
  row: SubscriptionRow,
  at: { anchorOn: string; number: number },
  lines: ReturnType<typeof invoiceLines>,
) {
  const { data, today } = desk;
  const { terms } = row;
  const plan = planById(data, terms.planId);
  const price = priceIn(plan, terms.currency);
  const period = periodOf(at.anchorOn, terms.interval, at.number);
  const invoice: InvoiceRow = {
    id: newId(data, 'pinv'),
    version: 1,
    number: invoiceNumber(data.invoices.length + 1),
    tenantId: tenant.id,
    subscriptionId: row.id,
    currency: terms.currency,
    issuedOn: today,
    dueOn: addDays(today, daysToPay),
    periodStart: period.start,
    periodEnd: period.end,
    lines,
    payments: [],
    voidReason: '',
  };
  data.invoices.push(invoice);
  row.running = {
    ...at,
    interval: terms.interval,
    currency: terms.currency,
    allowance: terms.allowance ?? plan.allowance,
    aiOverageMinor: price?.aiOverageMinor ?? 0,
    smsOverageMinor: price?.smsOverageMinor ?? 0,
    ai: 0,
    sms: 0,
  };
  row.version += 1;
  note(desk, {
    action: 'issued',
    resource: 'invoice',
    resourceId: invoice.id,
    resourceName: { en: invoice.number, bn: invoice.number },
    tenantId: tenant.id,
    changes: [{ field: 'totalMinor', before: '', after: String(totalOf(lines)) }],
  });
}

/** The next period in its turn, counted from the day the subscription began. */
export function renew(desk: Desk, tenant: TenantRow, row: SubscriptionRow) {
  const { current, next } = periodsOf(row);
  begin(desk, tenant, row, next, nextLines(desk.data, tenant, row, current.next));
}

/**
 * When an institution opens: after its trial the subscription begins today. After a suspension the
 * paid period goes on, and only if it is over does a new one begin today.
 */
export function startBilling(desk: Desk, tenant: TenantRow, row: SubscriptionRow) {
  const { data, today } = desk;
  const neverBilled = !data.invoices.some((item) => item.subscriptionId === row.id);
  if (!neverBilled && periodsOf(row).current.next > today) return;
  if (neverBilled) row.startedOn = today;
  const lines = neverBilled
    ? nextLines(data, { ...tenant, state: 'trial' }, row, today)
    : nextLines(data, tenant, row, today);
  begin(desk, tenant, row, { anchorOn: today, number: 1 }, lines);
}
