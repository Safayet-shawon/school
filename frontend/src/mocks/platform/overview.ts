import type { PlatformCurrency, PlatformOverview, PlatformRevenue } from '@/api/types';
import { addUp, sumOf } from '@/platform/finance/money';
import { monthlyRevenue, totalOf } from '@/platform/saas/billing';
import { isOpen } from '@/platform/saas/lifecycle';
import { clock } from '../clock';
import type { Desk } from './desk';
import type { TenantRow } from './types';
import {
  metersOf,
  openOn,
  planById,
  serviceState,
  statusFor,
  statusOf,
  studentsNow,
  subscriptionOf,
} from './views';

const currencies: readonly PlatformCurrency[] = ['BDT', 'USD'];

const countBy = <Key extends string, Row>(
  keys: readonly Key[],
  rows: readonly Row[],
  keyOf: (row: Row) => Key,
) =>
  Object.fromEntries(
    keys.map((key) => [key, rows.filter((row) => keyOf(row) === key).length]),
  ) as Record<Key, number>;

function revenueIn(
  desk: Desk,
  tenants: readonly TenantRow[],
  months: readonly string[],
  currency: PlatformCurrency,
): PlatformRevenue {
  const { data, today } = desk;
  const ids = new Set(tenants.map((item) => item.id));
  const invoices = data.invoices.filter(
    (item) => item.currency === currency && ids.has(item.tenantId) && !item.voidReason,
  );
  const payments = invoices.flatMap((item) => item.payments);
  const trend = months.map((month) => ({
    month,
    invoicedMinor: sumOf(
      invoices.filter((item) => item.issuedOn.startsWith(month)),
      (item) => totalOf(item.lines),
    ),
    collectedMinor: sumOf(
      payments.filter((item) => item.receivedOn.startsWith(month)),
      (item) => item.amountMinor,
    ),
  }));
  const recurring = tenants.flatMap((tenant) => {
    const { terms } = subscriptionOf(data, tenant.id);
    if (tenant.state !== 'active' || terms.currency !== currency) return [];
    const plan = planById(data, terms.planId);
    const activeStudents = studentsNow(tenant);
    return [monthlyRevenue({ plan, terms, activeStudents, periodStart: today })];
  });
  return {
    currency,
    recurringMinor: addUp(recurring),
    collectedMinor: sumOf(trend, (item) => item.collectedMinor),
    outstandingMinor: sumOf(invoices, openOn),
    overdueInvoices: invoices.filter((item) => statusOf(item, today) === 'overdue').length,
    trend,
  };
}

/** Figures over institutions. Amounts of two currencies stand side by side and are never added. */
export function overviewOf(
  desk: Desk,
  filter: { months: number; state: string | null; planId: string | null },
): PlatformOverview {
  const { data, may } = desk;
  const tenants = desk.empty
    ? []
    : desk.tenants.filter(
        (item) =>
          (!filter.state || item.state === filter.state) &&
          (!filter.planId || subscriptionOf(data, item.id).terms.planId === filter.planId),
      );
  const ids = new Set(tenants.map((item) => item.id));
  const months = data.tenants[0]!.students.slice(-filter.months).map((item) => item.month);
  const at = (rows: readonly { month: string; value: number }[], month: string) =>
    rows.find((item) => item.month === month)?.value ?? 0;
  const tickets = data.tickets.filter(
    (item) => ids.has(item.tenantId) && !['resolved', 'closed'].includes(item.status),
  );
  const states = data.services.map((item) => serviceState(data, item.id));
  const pending = [...data.lifecycle, ...data.dataRequests].filter(
    (item) => item.status === 'pending' && ids.has(item.tenantId),
  );
  return {
    asOf: clock.now,
    tenants: {
      total: tenants.length,
      ...countBy(['trial', 'active', 'suspended', 'archived'], tenants, (item) => item.state),
    },
    students: sumOf(
      tenants.filter((item) => isOpen(item.state)),
      studentsNow,
    ),
    // The running month counts like the figure above: nobody is active at a closed institution.
    studentTrend: months.map((month) => ({
      month,
      value: sumOf(
        tenants.filter((item) => isOpen(item.state) || !desk.today.startsWith(month)),
        (item) => at(item.students, month),
      ),
    })),
    subscriptions: may('platform.billing.view')
      ? countBy(['trialing', 'active', 'past_due', 'paused', 'ended'], tenants, (item) =>
          statusFor(desk, item),
        )
      : null,
    revenue: may('platform.billing.view')
      ? currencies.map((currency) => revenueIn(desk, tenants, months, currency))
      : null,
    usage: months.map((month) => {
      const rows = tenants.flatMap((item) => item.usage.filter((row) => row.month === month));
      return { month, ai: sumOf(rows, (row) => row.ai), sms: sumOf(rows, (row) => row.sms) };
    }),
    nearLimit: tenants.filter(
      (item) =>
        isOpen(item.state) &&
        metersOf(subscriptionOf(data, item.id)).some((meter) => meter.state !== 'normal'),
    ).length,
    health: may('platform.operations.view')
      ? {
          operational: states.filter((state) => state === 'operational').length,
          affected: states.filter((state) => state !== 'operational').length,
          openIncidents: data.incidents.filter((item) => item.status !== 'resolved').length,
        }
      : null,
    tickets: may('platform.support.view')
      ? {
          open: tickets.length,
          urgent: tickets.filter((item) => item.priority === 'urgent').length,
          unassigned: tickets.filter((item) => !item.assigneeId).length,
        }
      : null,
    waiting: pending.length,
  };
}
