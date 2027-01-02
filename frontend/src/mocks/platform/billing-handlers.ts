import type {
  FinanceCommand,
  FinanceReasonCommand,
  PlatformAllowance,
  PlatformPaymentInput,
  PlatformPlanChange,
  PlatformPlanInput,
  PlatformTermsInput,
  PlatformUsageInput,
} from '@/api/types';
import { priceIn, unitPrice } from '@/platform/saas/billing';
import { isOpen } from '@/platform/saas/lifecycle';
import { fitsLimit } from '@/platform/saas/usage';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, queryOf } from '../http';
import { command, conflict, differences, newId, note, pageOf, reading, type Desk } from './desk';
import { contains, searchOf } from './institution-handlers';
import { renew } from './periods';
import { platformShapes } from './shapes';
import type { InvoiceRow, PlanRow, SubscriptionRow } from './types';
import {
  invoiceView,
  isRenewable,
  metersOf,
  nameOf,
  openOn,
  periodsOf,
  planById,
  planView,
  statusFor,
  statusOf,
  subscriptionDetail,
  subscriptionView,
  tenantById,
} from './views';

/** A limit below what is included could never be reached as intended. */
function allowanceProblems(allowance: PlatformAllowance | null) {
  const fields: Record<string, string> = {};
  for (const kind of ['ai', 'sms'] as const) {
    const limit = allowance?.[`${kind}Limit`] ?? null;
    if (limit !== null && limit < allowance![`${kind}Included`]) {
      fields[`allowance.${kind}Limit`] = 'below_included';
    }
  }
  return fields;
}

function planProblems({ prices, modules, allowance, model, minimumStudents }: PlatformPlanInput) {
  const fields = allowanceProblems(allowance);
  if (prices.length === 0) fields.prices = 'required';
  else if (new Set(prices.map((item) => item.currency)).size < prices.length)
    fields.prices = 'twice';
  else if (prices.some((item) => item.monthlyMinor === null && item.yearlyMinor === null))
    fields.prices = 'no_interval';
  if (!modules.includes('admin')) fields.modules = 'admin_needed';
  if (model === 'fixed' && minimumStudents > 0) fields.minimumStudents = 'not_expected';
  return fields;
}

const planFacts = (body: Omit<PlanRow, 'id' | 'version' | 'status'>) => ({
  name: body.name,
  description: body.description,
  model: body.model,
  minimumStudents: body.minimumStudents,
  trialDays: body.trialDays,
  prices: body.prices,
  allowance: body.allowance,
  modules: body.modules,
});

/** What institutions with this plan rely on, and a new version of it would take away. */
function takenAway({ data }: Desk, body: PlatformPlanChange, row: PlanRow) {
  const users = data.subscriptions.filter((item) => item.terms.planId === row.id);
  if (users.length === 0) return null;
  if (body.model !== row.model) return conflict('model', 'in_use');
  if (users.some(({ terms }) => unitPrice(body, terms) === null || !priceIn(body, terms.currency)))
    return conflict('prices', 'in_use');
  return users.some(({ tenantId }) =>
    tenantById(data, tenantId).modules.some((item) => !body.modules.includes(item)),
  )
    ? conflict('modules', 'in_use')
    : null;
}

const findSubscription = (desk: Desk) =>
  desk.data.subscriptions.find(
    (item) => item.id === desk.params.subscriptionId && desk.sees(item.tenantId),
  );
const findInvoice = (desk: Desk) =>
  desk.data.invoices.find((item) => item.id === desk.params.invoiceId && desk.sees(item.tenantId));
const oneInvoice = (desk: Desk, id: string) =>
  invoiceView(
    desk,
    desk.data.invoices.find((item) => item.id === id)!,
  );

export const billingPart = [
  reading('/platform/plans', 'platform.billing.view', (desk) => ({
    items: desk.data.plans.map((item) => planView(desk, item)),
  })),

  command<PlatformPlanInput>({
    path: '/platform/plans',
    creates: true,
    permission: 'platform.billing.manage',
    shape: platformShapes.plan,
    run: (desk, body) => {
      const fields = planProblems(body);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const id = newId(desk.data, 'plan');
      desk.data.plans.push({ id, version: 1, ...planFacts(body), status: 'active' });
      note(desk, {
        action: 'created',
        resource: 'plan',
        resourceId: id,
        resourceName: body.name,
        changes: [{ field: 'model', before: '', after: body.model }],
      });
      return id;
    },
    view: (desk, id) => planView(desk, planById(desk.data, id)),
  }),

  command<PlatformPlanChange, PlanRow>({
    method: 'put',
    path: '/platform/plans/:planId',
    permission: 'platform.billing.manage',
    shape: platformShapes.planChange,
    find: (desk) => desk.data.plans.find((item) => item.id === desk.params.planId),
    refusal: takenAway,
    run: (desk, body, row) => {
      const fields = planProblems(body);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const next = { ...planFacts(body), status: body.status };
      const changes = differences({ ...planFacts(row), status: row.status }, next);
      if (changes.length === 0) return;
      Object.assign(row, next);
      row.version += 1;
      note(desk, {
        action: 'updated',
        resource: 'plan',
        resourceId: row.id,
        resourceName: row.name,
        changes,
        reason: body.reason,
      });
    },
    view: (desk, id) => planView(desk, planById(desk.data, id)),
  }),

  reading('/platform/subscriptions', 'platform.billing.view', (desk) => {
    const { data } = desk;
    const wrong = filtersOf(
      desk.request,
      {
        status: ['trialing', 'active', 'past_due', 'paused', 'ended'],
        planId: data.plans.map((item) => item.id),
        usage: ['near'],
        renewal: ['due'],
      },
      [],
    );
    if (wrong) return wrong;
    const query = queryOf(desk.request);
    const [status, planId] = [query.get('status'), query.get('planId')];
    const words = searchOf(desk);
    const rows = data.subscriptions.filter((item) => {
      const tenant = tenantById(data, item.tenantId);
      const name = nameOf(desk, tenant);
      return (
        desk.sees(tenant.id) &&
        (!status || statusFor(desk, tenant) === status) &&
        (!planId || item.terms.planId === planId) &&
        (!query.get('usage') ||
          (isOpen(tenant.state) && metersOf(item).some((meter) => meter.state !== 'normal'))) &&
        (!query.get('renewal') || isRenewable(tenant, periodsOf(item).current.next, desk.today)) &&
        contains(words, name.en, name.bn, tenant.slug)
      );
    });
    return pageOf(desk, rows, (item) => subscriptionView(desk, item));
  }),

  reading('/platform/subscriptions/:subscriptionId', 'platform.billing.view', (desk) => {
    const row = findSubscription(desk);
    return row ? subscriptionDetail(desk, row.id) : missing();
  }),

  command<PlatformTermsInput, SubscriptionRow>({
    method: 'put',
    path: '/platform/subscriptions/:subscriptionId',
    permission: 'platform.billing.manage',
    shape: platformShapes.terms,
    find: findSubscription,
    refusal: (desk, body, row) => {
      const { state } = tenantById(desk.data, row.tenantId);
      if (state === 'archived') return conflict('planId', 'ended');
      // Invoices in two currencies for one period could never be settled against each other.
      return state !== 'trial' && body.currency !== row.terms.currency
        ? conflict('currency', 'fixed_after_trial')
        : null;
    },
    run: (desk, body, row) => {
      const { data, today } = desk;
      const tenant = tenantById(data, row.tenantId);
      const fields = allowanceProblems(body.allowance);
      const plan = data.plans.find((item) => item.id === body.planId);
      if (!plan || (plan.status === 'archived' && plan.id !== row.terms.planId)) {
        fields.planId = 'unknown';
      } else if (!priceIn(plan, body.currency) || unitPrice(plan, body) === null) {
        fields.planId = 'no_price';
      } else if (tenant.modules.some((item) => !plan.modules.includes(item))) {
        fields.planId = 'modules_missing';
      }
      const until = body.discountUntil;
      if (until !== null && until < today && until !== row.terms.discountUntil) {
        fields.discountUntil = 'past';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const next = {
        planId: body.planId,
        currency: body.currency,
        interval: body.interval,
        contractPriceMinor: body.contractPriceMinor,
        discountPercent: body.discountPercent,
        discountUntil: until,
        autoRenew: body.autoRenew,
        allowance: body.allowance,
      };
      const changes = differences(row.terms, next);
      if (changes.length === 0) return;
      // The price of a period that runs stays. What may be used counts at once, because a school
      // that has reached its limit cannot wait for the next month.
      const moved = changes.some((item) => ['allowance', 'planId'].includes(item.field));
      if (moved) row.running.allowance = next.allowance ?? plan!.allowance;
      if (tenant.state === 'trial') {
        const price = priceIn(plan!, next.currency)!;
        Object.assign(row.running, {
          currency: next.currency,
          aiOverageMinor: price.aiOverageMinor,
          smsOverageMinor: price.smsOverageMinor,
        });
      }
      row.terms = next;
      row.version += 1;
      note(desk, {
        action: 'updated',
        resource: 'subscription',
        resourceId: row.id,
        resourceName: nameOf(desk, tenant),
        tenantId: tenant.id,
        changes,
        reason: body.reason,
      });
    },
    view: subscriptionDetail,
  }),

  command<FinanceCommand, SubscriptionRow>({
    path: '/platform/subscriptions/:subscriptionId/renewal',
    permission: 'platform.billing.manage',
    shape: platformShapes.renewal,
    find: findSubscription,
    refusal: (desk, _body, row) => {
      const tenant = tenantById(desk.data, row.tenantId);
      if (tenant.state !== 'active') return conflict('renewal', 'not_active');
      return isRenewable(tenant, periodsOf(row).current.next, desk.today)
        ? null
        : conflict('renewal', 'too_early');
    },
    run: (desk, _body, row) => renew(desk, tenantById(desk.data, row.tenantId), row),
    view: subscriptionDetail,
  }),

  command<PlatformUsageInput, SubscriptionRow>({
    path: '/platform/subscriptions/:subscriptionId/usage',
    permission: 'platform.billing.manage',
    shape: platformShapes.usage,
    find: findSubscription,
    refusal: (desk, body, row) => {
      if (!isOpen(tenantById(desk.data, row.tenantId).state)) {
        return conflict('units', 'not_active');
      }
      const meter = metersOf(row).find((item) => item.kind === body.kind)!;
      return fitsLimit(meter, body.units) ? null : conflict('units', 'over_limit');
    },
    run: (desk, body, row) => {
      const tenant = tenantById(desk.data, row.tenantId);
      const before = row.running[body.kind];
      row.running[body.kind] += body.units;
      tenant.usage.at(-1)![body.kind] += body.units;
      row.version += 1;
      note(desk, {
        action: 'recorded',
        resource: 'usage',
        resourceId: row.id,
        resourceName: nameOf(desk, tenant),
        tenantId: tenant.id,
        changes: [
          { field: body.kind, before: String(before), after: String(row.running[body.kind]) },
        ],
      });
      return row.id;
    },
    view: subscriptionDetail,
  }),

  reading('/platform/invoices', 'platform.billing.view', (desk) => {
    const wrong = filtersOf(
      desk.request,
      { status: ['open', 'overdue', 'paid', 'void'], currency: ['BDT', 'USD'] },
      [],
    );
    if (wrong) return wrong;
    const query = queryOf(desk.request);
    const [status, currency] = [query.get('status'), query.get('currency')];
    const words = searchOf(desk);
    const rows = desk.data.invoices
      .filter((item) => {
        const name = nameOf(desk, tenantById(desk.data, item.tenantId));
        return (
          desk.sees(item.tenantId) &&
          (!status || statusOf(item, desk.today) === status) &&
          (!currency || item.currency === currency) &&
          contains(words, item.number, name.en, name.bn)
        );
      })
      .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn) || b.number.localeCompare(a.number));
    return pageOf(desk, rows, (item) => invoiceView(desk, item));
  }),

  reading('/platform/invoices/:invoiceId', 'platform.billing.view', (desk) => {
    const row = findInvoice(desk);
    return row ? invoiceView(desk, row) : missing();
  }),

  command<PlatformPaymentInput, InvoiceRow>({
    path: '/platform/invoices/:invoiceId/payments',
    permission: 'platform.billing.manage',
    shape: platformShapes.payment,
    find: findInvoice,
    refusal: (_, _body, row) => {
      if (row.voidReason) return conflict('amountMinor', 'void');
      return openOn(row) <= 0 ? conflict('amountMinor', 'paid') : null;
    },
    run: (desk, body, row) => {
      if (body.amountMinor > openOn(row)) {
        return fieldsProblem({ amountMinor: 'more_than_open' });
      }
      row.payments.push({
        id: newId(desk.data, 'ppay'),
        receivedOn: desk.today,
        amountMinor: body.amountMinor,
        method: body.method,
        reference: body.reference.trim(),
        byId: desk.me,
      });
      row.version += 1;
      note(desk, {
        action: 'paid',
        resource: 'invoice',
        resourceId: row.id,
        resourceName: { en: row.number, bn: row.number },
        tenantId: row.tenantId,
        changes: [{ field: 'amountMinor', before: '', after: String(body.amountMinor) }],
      });
    },
    view: oneInvoice,
  }),

  command<FinanceReasonCommand, InvoiceRow>({
    path: '/platform/invoices/:invoiceId/void',
    permission: 'platform.billing.manage',
    shape: platformShapes.cancel,
    find: findInvoice,
    refusal: (_, _body, row) => {
      if (row.voidReason) return conflict('reason', 'void');
      return row.payments.length > 0 ? conflict('reason', 'has_payments') : null;
    },
    run: (desk, body, row) => {
      const before = statusOf(row, desk.today);
      row.voidReason = body.reason.trim();
      row.version += 1;
      note(desk, {
        action: 'voided',
        resource: 'invoice',
        resourceId: row.id,
        resourceName: { en: row.number, bn: row.number },
        tenantId: row.tenantId,
        changes: [{ field: 'status', before, after: 'void' }],
        reason: body.reason,
      });
    },
    view: oneInvoice,
  }),
];
