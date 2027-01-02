import type {
  LocalizedText,
  PlatformAuditEntry,
  PlatformDataRequest,
  PlatformIncident,
  PlatformInvoice,
  PlatformLifecycleRequest,
  PlatformOperator,
  PlatformOperatorRef,
  PlatformPlan,
  PlatformService,
  PlatformServiceState,
  PlatformSubscription,
  PlatformSubscriptionDetail,
  PlatformTenant,
  PlatformTenantDetail,
  PlatformTenantRef,
  PlatformTicket,
  PlatformTicketDetail,
} from '@/api/types';
import { sumOf } from '@/platform/finance/money';
import { coversReach, reachesTenant } from '@/platform/saas/access';
import {
  addDays,
  invoiceLines,
  invoiceStatus,
  monthsIn,
  billedQuantity,
  periodOf,
  renewalDays,
  subscriptionStatus,
  totalOf,
  unitPrice,
} from '@/platform/saas/billing';
import { nextStates } from '@/platform/saas/lifecycle';
import { meterOf, usageKinds } from '@/platform/saas/usage';
import type { Desk } from './desk';
import type {
  AuditRow,
  DataRequestRow,
  IncidentRow,
  InvoiceRow,
  LifecycleRow,
  OperatorRow,
  PlanRow,
  PlatformData,
  ServiceRow,
  SubscriptionRow,
  TenantRow,
  TicketRow,
} from './types';

export const tenantById = (data: PlatformData, id: string) =>
  data.tenants.find((item) => item.id === id)!;
export const planById = (data: PlatformData, id: string) =>
  data.plans.find((item) => item.id === id)!;
export const subscriptionOf = (data: PlatformData, tenantId: string) =>
  data.subscriptions.find((item) => item.tenantId === tenantId)!;

/** The latest count of active students. A number the meter sends, never a list. */
export const studentsNow = (tenant: TenantRow) => tenant.students.at(-1)?.value ?? 0;

export function operatorRef({ data }: Desk, id: string): PlatformOperatorRef {
  const row = data.operators.find((item) => item.id === id);
  return { id, name: row?.name ?? { en: id, bn: id } };
}

export const nameOf = (desk: Desk, tenant: TenantRow): LocalizedText =>
  desk.record(tenant)?.name ?? tenant.name;

export const tenantRef = (desk: Desk, id: string): PlatformTenantRef => {
  const tenant = tenantById(desk.data, id);
  return { id, name: nameOf(desk, tenant), state: tenant.state };
};

export const paidOn = (invoice: InvoiceRow) => sumOf(invoice.payments, (item) => item.amountMinor);

export const statusOf = (invoice: InvoiceRow, today: string) =>
  invoiceStatus(
    { ...invoice, totalMinor: totalOf(invoice.lines), paidMinor: paidOn(invoice) },
    today,
  );

export const openOn = (invoice: InvoiceRow) =>
  invoice.voidReason ? 0 : totalOf(invoice.lines) - paidOn(invoice);

export function statusFor({ data, today }: Desk, tenant: TenantRow) {
  const overdue = data.invoices.some(
    (item) => item.tenantId === tenant.id && statusOf(item, today) === 'overdue',
  );
  return subscriptionStatus(tenant.state, overdue);
}

export const pendingLifecycle = (data: PlatformData, tenantId: string) =>
  data.lifecycle.find((item) => item.tenantId === tenantId && item.status === 'pending');

export function tenantView(desk: Desk, tenant: TenantRow): PlatformTenant {
  const record = desk.record(tenant);
  const subscription = subscriptionOf(desk.data, tenant.id);
  return {
    id: tenant.id,
    version: tenant.version,
    slug: tenant.slug,
    name: record?.name ?? tenant.name,
    shortName: record?.shortName ?? tenant.shortName,
    address: record?.address ?? tenant.address,
    state: tenant.state,
    hasSite: tenant.hasSite,
    campuses: tenant.campuses.length,
    planName: planById(desk.data, subscription.terms.planId).name,
    subscriptionId: subscription.id,
    subscriptionStatus: desk.may('platform.billing.view') ? statusFor(desk, tenant) : null,
    activeStudents: studentsNow(tenant),
    createdOn: tenant.createdOn,
    trialEndsOn: tenant.state === 'trial' ? tenant.trialEndsOn : null,
    pendingState: pendingLifecycle(desk.data, tenant.id)?.to ?? null,
  };
}

export const lifecycleView = (desk: Desk, row: LifecycleRow): PlatformLifecycleRequest => ({
  id: row.id,
  version: row.version,
  tenant: tenantRef(desk, row.tenantId),
  from: row.from,
  to: row.to,
  reason: row.reason,
  status: row.status,
  requestedBy: operatorRef(desk, row.requestedById),
  requestedAt: row.requestedAt,
  decidedBy: row.decidedById ? operatorRef(desk, row.decidedById) : null,
  decidedAt: row.decidedAt,
  note: row.note,
  mayDecide:
    row.status === 'pending' &&
    row.requestedById !== desk.me &&
    desk.may('platform.lifecycle.approve'),
});

export const dataRequestView = (desk: Desk, row: DataRequestRow): PlatformDataRequest => ({
  id: row.id,
  version: row.version,
  number: row.number,
  tenant: tenantRef(desk, row.tenantId),
  kind: row.kind,
  requester: row.requester,
  reason: row.reason,
  retentionMonths: row.retentionMonths,
  status: row.status,
  loggedBy: operatorRef(desk, row.loggedById),
  loggedAt: row.loggedAt,
  decidedBy: row.decidedById ? operatorRef(desk, row.decidedById) : null,
  decidedAt: row.decidedAt,
  note: row.note,
  outcome: row.outcome,
  mayDecide:
    row.status === 'pending' && row.loggedById !== desk.me && desk.may('platform.requests.review'),
});

/** An operator with a few institutions reads only what was done to those. */
export const auditRows = ({ data, session, sees }: Desk) =>
  data.audit.filter(({ tenantId }) =>
    tenantId === null ? session.platform!.tenantIds === null : sees(tenantId),
  );

export const auditView = (desk: Desk, row: AuditRow): PlatformAuditEntry => {
  const { operatorId, tenantId, ...facts } = row;
  return {
    ...facts,
    operator: operatorRef(desk, operatorId),
    tenant: tenantId ? tenantRef(desk, tenantId) : null,
  };
};

const mostHistory = 12;

export function tenantDetail(desk: Desk, id: string): PlatformTenantDetail {
  const { data } = desk;
  const tenant = tenantById(data, id);
  const record = desk.record(tenant);
  return {
    tenant: tenantView(desk, tenant),
    configuration: {
      ...tenant.configuration,
      ...(record
        ? {
            defaultLanguage: record.defaultLanguage,
            timeZone: record.timeZone,
            theme: record.theme,
          }
        : {}),
      emblem: record?.emblem.src ?? null,
      ownedBySchool: tenant.hasSite,
    },
    modules: tenant.modules,
    availableModules: planById(data, subscriptionOf(data, id).terms.planId).modules,
    campuses: tenant.campuses,
    invitation: tenant.invitation,
    retentionMonths: tenant.retentionMonths,
    students: tenant.students,
    lifecycle: data.lifecycle
      .filter((item) => item.tenantId === id)
      .map((item) => lifecycleView(desk, item)),
    dataRequests: data.dataRequests
      .filter((item) => item.tenantId === id)
      .map((item) => dataRequestView(desk, item)),
    // Who changed a price belongs to billing, so it is left out for everybody else.
    history: auditRows(desk)
      .filter(
        (item) =>
          item.tenantId === id &&
          (desk.may('platform.audit.view') ||
            ['tenant', 'configuration', 'entitlements', 'lifecycle', 'data_request'].includes(
              item.resource,
            )),
      )
      .slice(0, mostHistory)
      .map((item) => auditView(desk, item)),
    nextStates: pendingLifecycle(data, id) ? [] : [...nextStates(tenant.state)],
  };
}

export const planView = ({ data, tenants }: Desk, plan: PlanRow): PlatformPlan => ({
  ...plan,
  tenants: tenants.filter((item) => subscriptionOf(data, item.id).terms.planId === plan.id).length,
});

/** The period that runs, and the one that the next renewal begins. */
export function periodsOf({ running, terms }: SubscriptionRow) {
  const current = periodOf(running.anchorOn, running.interval, running.number);
  const same = running.interval === terms.interval;
  const next = same
    ? { anchorOn: running.anchorOn, number: running.number + 1 }
    : { anchorOn: current.next, number: 1 };
  return { current, next };
}

export const metersOf = ({ running }: SubscriptionRow) =>
  usageKinds.map((kind) =>
    meterOf(kind, running[kind], running.allowance, monthsIn[running.interval]),
  );

/** The lines of the next invoice as things stand now. A trial pays nothing for what it used. */
export function nextLines(
  data: PlatformData,
  tenant: TenantRow,
  row: SubscriptionRow,
  start: string,
) {
  const [ai, sms] = metersOf(row);
  return invoiceLines({
    plan: planById(data, row.terms.planId),
    terms: row.terms,
    activeStudents: studentsNow(tenant),
    periodStart: start,
    overage:
      tenant.state === 'trial'
        ? undefined
        : {
            ai: ai!.overage,
            sms: sms!.overage,
            aiMinor: row.running.aiOverageMinor,
            smsMinor: row.running.smsOverageMinor,
          },
  });
}

export const isRenewable = (tenant: TenantRow, renewsOn: string, today: string) =>
  tenant.state === 'active' && addDays(renewsOn, -renewalDays) <= today;

export function subscriptionView(desk: Desk, row: SubscriptionRow): PlatformSubscription {
  const { data, today } = desk;
  const tenant = tenantById(data, row.tenantId);
  const plan = planById(data, row.terms.planId);
  const trial = tenant.state === 'trial';
  const { current } = periodsOf(row);
  const renewsOn = trial ? (tenant.trialEndsOn ?? today) : current.next;
  const lines =
    tenant.state === 'archived' ? [] : nextLines(data, tenant, row, trial ? today : renewsOn);
  const owed = new Map<PlatformInvoice['currency'], number>();
  for (const invoice of data.invoices) {
    const open = invoice.tenantId === tenant.id ? openOn(invoice) : 0;
    if (open > 0) owed.set(invoice.currency, (owed.get(invoice.currency) ?? 0) + open);
  }
  return {
    id: row.id,
    version: row.version,
    tenant: tenantRef(desk, tenant.id),
    planName: plan.name,
    model: plan.model,
    status: statusFor(desk, tenant),
    terms: row.terms,
    unitMinor: unitPrice(plan, row.terms) ?? 0,
    billedStudents: plan.model === 'per_student' ? billedQuantity(plan, studentsNow(tenant)) : null,
    startedOn: row.startedOn,
    periodStart: trial ? tenant.createdOn : current.start,
    renewsOn,
    meters: metersOf(row),
    nextLines: lines,
    nextTotalMinor: totalOf(lines),
    outstandingMinor: [...owed].map(([currency, amountMinor]) => ({ currency, amountMinor })),
    renewable: isRenewable(tenant, renewsOn, today),
  };
}

export function invoiceView(desk: Desk, row: InvoiceRow): PlatformInvoice {
  const { tenantId, payments, ...facts } = row;
  const totalMinor = totalOf(row.lines);
  return {
    ...facts,
    tenant: tenantRef(desk, tenantId),
    totalMinor,
    paidMinor: paidOn(row),
    outstandingMinor: openOn(row),
    status: statusOf(row, desk.today),
    payments: payments.map(({ byId, ...payment }) => ({
      ...payment,
      recordedBy: operatorRef(desk, byId),
    })),
  };
}

export function subscriptionDetail(desk: Desk, id: string): PlatformSubscriptionDetail {
  const { data } = desk;
  const row = data.subscriptions.find((item) => item.id === id)!;
  return {
    subscription: subscriptionView(desk, row),
    invoices: data.invoices
      .filter((item) => item.subscriptionId === id)
      .map((item) => invoiceView(desk, item))
      .reverse(),
    usage: tenantById(data, row.tenantId).usage,
    history: auditRows(desk)
      .filter(
        (item) =>
          item.tenantId === row.tenantId &&
          ['subscription', 'invoice', 'usage'].includes(item.resource),
      )
      .slice(0, mostHistory)
      .map((item) => auditView(desk, item)),
  };
}

export function ticketView(desk: Desk, row: TicketRow): PlatformTicket {
  const { id, version, number, subject, category, priority, status, openedAt, updatedAt } = row;
  return {
    id,
    version,
    number,
    tenant: tenantRef(desk, row.tenantId),
    subject,
    category,
    priority,
    status,
    assignee: row.assigneeId ? operatorRef(desk, row.assigneeId) : null,
    openedAt,
    updatedAt,
  };
}

/** Operators who can work on a ticket: active, with the right to, and with this institution. */
export const assigneesFor = (data: PlatformData, tenantId: string) =>
  data.operators.filter(
    (item) =>
      item.active &&
      item.permissions.includes('platform.support.manage') &&
      reachesTenant(item, tenantId),
  );

export function ticketDetail(desk: Desk, id: string): PlatformTicketDetail {
  const row = desk.data.tickets.find((item) => item.id === id)!;
  return {
    ticket: ticketView(desk, row),
    description: row.description,
    contact: row.contact,
    history: [...row.history]
      .reverse()
      .map(({ byId, ...event }) => ({ ...event, by: byId ? operatorRef(desk, byId) : null })),
    assignees: assigneesFor(desk.data, row.tenantId).map((item) => operatorRef(desk, item.id)),
  };
}

/** A service is as well as the worst incident that is open for it. */
export function serviceState(data: PlatformData, id: string): PlatformServiceState {
  const open = data.incidents.filter(
    (item) => item.status !== 'resolved' && item.serviceIds.includes(id),
  );
  if (open.some((item) => item.impact === 'outage')) return 'outage';
  return open.length > 0 ? 'degraded' : 'operational';
}

const hoursLost: Record<PlatformServiceState, number> = {
  operational: 0,
  degraded: 0.5,
  outage: 2,
};

export function serviceView({ data }: Desk, row: ServiceRow): PlatformService {
  const state = serviceState(data, row.id);
  const days = [...row.days, state];
  const lost = sumOf(days, (day) => hoursLost[day]);
  return { ...row, state, days, uptime: 1 - lost / (days.length * 24) };
}

export const incidentView = (desk: Desk, row: IncidentRow): PlatformIncident => {
  const { serviceIds, updates, ...facts } = row;
  return {
    ...facts,
    services: desk.data.services
      .filter((item) => serviceIds.includes(item.id))
      .map(({ id, name }) => ({ id, name })),
    updates: updates.map(({ byId, ...update }) => ({ ...update, by: operatorRef(desk, byId) })),
  };
};

/** Why the caller cannot change this operator, or null. */
export function lockOf(desk: Desk, row: OperatorRow): PlatformOperator['locked'] {
  if (!desk.may('platform.operators.manage')) return 'view_only';
  if (row.id === desk.me) return 'self';
  return coversReach(desk.session.platform!, row) ? null : 'holds_more';
}

export function operatorView(desk: Desk, row: OperatorRow): PlatformOperator {
  const { tenantIds, ...facts } = row;
  return {
    ...facts,
    tenants: tenantIds?.filter(desk.sees).map((id) => tenantRef(desk, id)) ?? null,
    locked: lockOf(desk, row),
  };
}
