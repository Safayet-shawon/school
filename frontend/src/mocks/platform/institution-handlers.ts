import type {
  FinanceDecision,
  PlatformConfigurationInput,
  PlatformDataRequestInput,
  PlatformEntitlementInput,
  PlatformLifecycleInput,
  PlatformTenantInput,
  PlatformTenantState,
  Theme,
} from '@/api/types';
import { addDays, priceIn, unitPrice } from '@/platform/saas/billing';
import { nextStates } from '@/platform/saas/lifecycle';
import { themeIssues } from '@/platform/tenancy/theme';
import { clock } from '../clock';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, queryOf } from '../http';
import { command, conflict, differences, newId, note, pageOf, reading, type Desk } from './desk';
import { overviewOf } from './overview';
import { startBilling } from './periods';
import { platformShapes } from './shapes';
import type { DataRequestRow, LifecycleRow, TenantRow } from './types';
import {
  dataRequestView,
  lifecycleView,
  nameOf,
  operatorRef,
  pendingLifecycle,
  planById,
  planView,
  statusFor,
  studentsNow,
  subscriptionOf,
  tenantById,
  tenantDetail,
  tenantRef,
  tenantView,
} from './views';

const states = ['trial', 'active', 'suspended', 'archived'] as const;
const subscriptionStates = ['trialing', 'active', 'past_due', 'paused', 'ended'] as const;
const requestStates = ['pending', 'approved', 'rejected'] as const;

/** Words a person typed once. They are shown as they are in both languages. */
export const typed = (words: string) => ({ en: words.trim(), bn: words.trim() });

const findTenant = (desk: Desk) => desk.tenants.find((item) => item.id === desk.params.tenantId);

const seek = (desk: Desk) => queryOf(desk.request).get('q')?.trim().toLowerCase() ?? '';
export const contains = (words: string, ...texts: string[]) =>
  !words || texts.some((item) => item.toLowerCase().includes(words));
export const searchOf = seek;

/** Names every colour that could not be read on the pages of the institution. */
function themeProblems(theme: Theme) {
  return Object.fromEntries(themeIssues(theme).map((key) => [`theme.${key}`, 'contrast']));
}

const domainPattern = /^(?=.{4,120}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

function domainProblem(desk: Desk, domain: string, ownId?: string) {
  if (!domain) return null;
  if (!domainPattern.test(domain)) return 'malformed';
  return desk.data.tenants.some((item) => item.id !== ownId && item.configuration.domain === domain)
    ? 'duplicate'
    : null;
}

/** Checks a list of modules against the plan. Without administration nobody could run the school. */
function modulesProblem(modules: readonly string[], offered: readonly string[]) {
  if (!modules.includes('admin')) return 'admin_needed';
  return modules.every((item) => offered.includes(item)) ? null : 'not_in_plan';
}

/** Puts a decision of two people into effect. */
function enter(desk: Desk, tenant: TenantRow, to: PlatformTenantState) {
  tenant.state = to;
  tenant.version += 1;
  if (to === 'active') startBilling(desk, tenant, subscriptionOf(desk.data, tenant.id));
}

/** What a decision needs, whatever it is about. */
function decisionProblem(
  desk: Desk,
  body: FinanceDecision,
  row: { status: string },
  askedBy: string,
) {
  if (row.status !== 'pending') return conflict('decision', 'decided');
  if (askedBy === desk.me) return conflict('decision', 'own_request');
  return body.decision === 'rejected' && !body.note.trim()
    ? fieldsProblem({ note: 'required' })
    : null;
}

function decide(desk: Desk, body: FinanceDecision, row: LifecycleRow | DataRequestRow) {
  row.status = body.decision;
  row.decidedById = desk.me;
  row.decidedAt = clock.now;
  row.note = body.note.trim();
  row.version += 1;
}

export const institutionPart = [
  reading('/platform/overview', null, (desk) => {
    const plans = desk.data.plans.map((item) => item.id);
    const wrong = filtersOf(
      desk.request,
      { months: ['3', '6', '12'], state: states, planId: plans },
      [],
    );
    if (wrong) return wrong;
    const query = queryOf(desk.request);
    return overviewOf(desk, {
      months: Number(query.get('months') ?? 6),
      state: query.get('state'),
      planId: query.get('planId'),
    });
  }),

  reading('/platform/options', null, (desk) => ({
    plans:
      desk.may('platform.institutions.manage') || desk.may('platform.billing.view')
        ? desk.data.plans.map((item) => planView(desk, item))
        : [],
    tenants: desk.tenants.map((item) => tenantRef(desk, item.id)),
    operators: desk.data.operators.map((item) => operatorRef(desk, item.id)),
  })),

  reading('/platform/tenants', 'platform.institutions.view', (desk) => {
    const wrong = filtersOf(
      desk.request,
      {
        state: states,
        subscription: subscriptionStates,
        planId: desk.data.plans.map((item) => item.id),
        sort: ['name', 'newest', 'students'],
      },
      [],
    );
    if (wrong) return wrong;
    const query = queryOf(desk.request);
    const [state, planId, subscription] = ['state', 'planId', 'subscription'].map((key) =>
      query.get(key),
    );
    // Asking for a payment status would tell who pays late, so it needs the same right as seeing it.
    if (subscription && !desk.may('platform.billing.view')) {
      return fieldsProblem({ subscription: 'malformed' });
    }
    const words = seek(desk);
    const rows = desk.tenants.filter((item) => {
      const name = nameOf(desk, item);
      return (
        (!state || item.state === state) &&
        (!planId || subscriptionOf(desk.data, item.id).terms.planId === planId) &&
        (!subscription || statusFor(desk, item) === subscription) &&
        contains(words, name.en, name.bn, item.slug, item.address.en, item.address.bn)
      );
    });
    const sort = query.get('sort') ?? 'name';
    rows.sort((a, b) =>
      sort === 'newest'
        ? b.createdOn.localeCompare(a.createdOn)
        : sort === 'students'
          ? studentsNow(b) - studentsNow(a)
          : nameOf(desk, a).en.localeCompare(nameOf(desk, b).en),
    );
    return pageOf(desk, rows, (item) => tenantView(desk, item));
  }),

  command<PlatformTenantInput & { submissionKey: string }>({
    path: '/platform/tenants',
    creates: true,
    permission: 'platform.institutions.manage',
    shape: platformShapes.tenant,
    run: (desk, body) => {
      const { data, today } = desk;
      // Somebody who looks after a few institutions could not see the new one.
      if (desk.session.platform!.tenantIds !== null) return conflict('slug', 'limited_reach');
      const fields: Record<string, string> = {};
      const plan = data.plans.find((item) => item.id === body.planId && item.status === 'active');
      const terms = { ...body, contractPriceMinor: null };
      if (!plan) fields.planId = 'unknown';
      else if (unitPrice(plan, terms) === null) fields.planId = 'no_price';
      const modules = plan && modulesProblem(body.modules, plan.modules);
      if (modules) fields.modules = modules;
      Object.assign(fields, themeProblems(body.theme));
      const email = body.administrator.email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fields['administrator.email'] = 'malformed';
      if (data.tenants.some((item) => item.slug === body.slug)) {
        fields.slug = 'duplicate';
      }
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);

      const id = newId(data, 'inst');
      const price = priceIn(plan!, body.currency)!;
      const blank = data.tenants[0]!.students.map(({ month }) => month);
      const name = { en: body.name.en.trim(), bn: body.name.bn.trim() };
      data.tenants.push({
        id,
        version: 1,
        slug: body.slug,
        name,
        shortName: body.shortName,
        address: body.address,
        state: 'trial',
        hasSite: false,
        campuses: [body.campus],
        modules: body.modules,
        configuration: {
          defaultLanguage: body.defaultLanguage,
          timeZone: body.timeZone,
          theme: body.theme,
          domain: '',
          whiteLabel: false,
        },
        createdOn: today,
        trialEndsOn: addDays(today, plan!.trialDays),
        retentionMonths: 84,
        invitation: {
          name: body.administrator.name,
          email,
          status: 'sent',
          sentAt: clock.now,
          expiresOn: addDays(today, 7),
        },
        students: blank.map((month) => ({ month, value: 0 })),
        usage: blank.map((month) => ({ month, ai: 0, sms: 0 })),
      });
      data.subscriptions.push({
        id: newId(data, 'sub'),
        version: 1,
        tenantId: id,
        terms: {
          planId: plan!.id,
          currency: body.currency,
          interval: body.interval,
          contractPriceMinor: null,
          discountPercent: 0,
          discountUntil: null,
          autoRenew: true,
          allowance: null,
        },
        startedOn: today,
        running: {
          anchorOn: today,
          number: 1,
          interval: 'monthly',
          currency: body.currency,
          allowance: plan!.allowance,
          aiOverageMinor: price.aiOverageMinor,
          smsOverageMinor: price.smsOverageMinor,
          ai: 0,
          sms: 0,
        },
      });
      note(desk, {
        action: 'created',
        resource: 'tenant',
        resourceId: id,
        resourceName: name,
        tenantId: id,
        changes: [
          { field: 'state', before: '', after: 'trial' },
          { field: 'planName', before: '', after: plan!.name.en },
        ],
      });
      return id;
    },
    view: tenantDetail,
  }),

  reading('/platform/tenants/:tenantId', 'platform.institutions.view', (desk) => {
    const tenant = findTenant(desk);
    return tenant ? tenantDetail(desk, tenant.id) : missing();
  }),

  command<PlatformConfigurationInput, TenantRow>({
    method: 'put',
    path: '/platform/tenants/:tenantId/configuration',
    permission: 'platform.institutions.manage',
    shape: platformShapes.configuration,
    find: findTenant,
    refusal: (_, _body, row) =>
      row.state === 'archived' ? conflict('configuration', 'archived') : null,
    run: (desk, body, row) => {
      const { configuration: before } = tenantDetail(desk, row.id);
      const next = {
        defaultLanguage: body.defaultLanguage,
        timeZone: body.timeZone,
        theme: body.theme,
        domain: body.domain.trim().toLowerCase(),
        whiteLabel: body.whiteLabel,
      };
      const own = {
        defaultLanguage: before.defaultLanguage,
        timeZone: before.timeZone,
        theme: before.theme,
        domain: before.domain,
        whiteLabel: before.whiteLabel,
      };
      const changes = differences(own, next);
      // A school that runs here looks after these itself. Zerosoft26 never changes them for it.
      if (
        before.ownedBySchool &&
        changes.some((item) => ['defaultLanguage', 'timeZone', 'theme'].includes(item.field))
      ) {
        return conflict('theme', 'owned_by_school');
      }
      const domain = domainProblem(desk, next.domain, row.id);
      const fields = {
        ...(before.ownedBySchool ? {} : themeProblems(body.theme)),
        ...(domain ? { domain } : {}),
      };
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      if (changes.length === 0) return;
      row.configuration = next;
      row.version += 1;
      note(desk, {
        action: 'updated',
        resource: 'configuration',
        resourceId: row.id,
        resourceName: nameOf(desk, row),
        tenantId: row.id,
        changes,
        reason: body.reason,
      });
    },
    view: tenantDetail,
  }),

  command<PlatformEntitlementInput, TenantRow>({
    method: 'put',
    path: '/platform/tenants/:tenantId/entitlements',
    permission: 'platform.institutions.manage',
    shape: platformShapes.entitlements,
    find: findTenant,
    refusal: (_, _body, row) => (row.state === 'archived' ? conflict('modules', 'archived') : null),
    run: (desk, body, row) => {
      const plan = planById(desk.data, subscriptionOf(desk.data, row.id).terms.planId);
      const modules = modulesProblem(body.modules, plan.modules);
      if (modules) return fieldsProblem({ modules });
      const next = plan.modules.filter((item) => body.modules.includes(item));
      const order = plan.modules.filter((item) => row.modules.includes(item));
      const changes = differences({ modules: order }, { modules: next });
      if (changes.length === 0) return;
      row.modules = next;
      row.version += 1;
      note(desk, {
        action: 'updated',
        resource: 'entitlements',
        resourceId: row.id,
        resourceName: nameOf(desk, row),
        tenantId: row.id,
        changes,
        reason: body.reason,
      });
    },
    view: tenantDetail,
  }),

  command<PlatformLifecycleInput, TenantRow>({
    path: '/platform/tenants/:tenantId/lifecycle-requests',
    creates: true,
    permission: 'platform.institutions.manage',
    shape: platformShapes.lifecycle,
    find: findTenant,
    refusal: (desk, body, row) =>
      pendingLifecycle(desk.data, row.id)
        ? conflict('to', 'waiting')
        : nextStates(row.state).includes(body.to)
          ? null
          : conflict('to', 'not_possible'),
    run: (desk, body, row) => ask(desk, row, body.to, body.reason),
    view: (desk, id) =>
      lifecycleView(
        desk,
        desk.data.lifecycle.find((item) => item.id === id)!,
      ),
  }),

  reading('/platform/lifecycle-requests', 'platform.institutions.view', (desk) => {
    const wrong = filtersOf(desk.request, { status: requestStates }, []);
    if (wrong) return wrong;
    const status = queryOf(desk.request).get('status');
    const rows = desk.data.lifecycle.filter(
      (item) => desk.sees(item.tenantId) && (!status || item.status === status),
    );
    return pageOf(desk, rows, (item) => lifecycleView(desk, item));
  }),

  command<FinanceDecision, LifecycleRow>({
    path: '/platform/lifecycle-requests/:requestId/decision',
    permission: 'platform.lifecycle.approve',
    shape: platformShapes.decision,
    find: (desk) =>
      desk.data.lifecycle.find(
        (item) => item.id === desk.params.requestId && desk.sees(item.tenantId),
      ),
    refusal: (desk, body, row) =>
      decisionProblem(desk, body, row, row.requestedById) ??
      (tenantById(desk.data, row.tenantId).state === row.from
        ? null
        : conflict('decision', 'state_changed')),
    run: (desk, body, row) => {
      const tenant = tenantById(desk.data, row.tenantId);
      decide(desk, body, row);
      note(desk, {
        action: body.decision,
        resource: 'lifecycle',
        resourceId: row.id,
        resourceName: nameOf(desk, tenant),
        tenantId: tenant.id,
        changes:
          body.decision === 'approved' ? [{ field: 'state', before: row.from, after: row.to }] : [],
        reason: body.note,
      });
      if (body.decision === 'approved') enter(desk, tenant, row.to);
    },
    view: (desk, id) =>
      lifecycleView(
        desk,
        desk.data.lifecycle.find((item) => item.id === id)!,
      ),
  }),

  command<PlatformDataRequestInput, TenantRow>({
    path: '/platform/tenants/:tenantId/data-requests',
    creates: true,
    permission: 'platform.institutions.manage',
    shape: platformShapes.dataRequest,
    find: findTenant,
    refusal: (desk, body, row) => {
      const waiting = desk.data.dataRequests.some(
        (item) => item.tenantId === row.id && item.kind === body.kind && item.status === 'pending',
      );
      if (waiting) return conflict('kind', 'waiting');
      return body.kind === 'deactivation' && !nextStates(row.state).includes('suspended')
        ? conflict('kind', 'not_possible')
        : null;
    },
    run: (desk, body, row) => {
      const { data } = desk;
      if ((body.kind === 'retention') !== (body.retentionMonths !== null)) {
        return fieldsProblem({
          retentionMonths: body.kind === 'retention' ? 'required' : 'not_expected',
        });
      }
      const id = newId(data, 'pdr');
      const number = `ZS-D-${String(data.dataRequests.length + 11).padStart(4, '0')}`;
      data.dataRequests.unshift({
        id,
        version: 1,
        number,
        tenantId: row.id,
        kind: body.kind,
        requester: body.requester.trim(),
        reason: body.reason.trim(),
        retentionMonths: body.retentionMonths,
        status: 'pending',
        loggedById: desk.me,
        loggedAt: clock.now,
        decidedById: null,
        decidedAt: null,
        note: '',
        outcome: null,
      });
      note(desk, {
        action: 'requested',
        resource: 'data_request',
        resourceId: id,
        resourceName: { en: number, bn: number },
        tenantId: row.id,
        changes: [{ field: 'kind', before: '', after: body.kind }],
        reason: body.reason,
      });
      return id;
    },
    view: (desk, id) =>
      dataRequestView(
        desk,
        desk.data.dataRequests.find((item) => item.id === id)!,
      ),
  }),

  reading('/platform/data-requests', 'platform.institutions.view', (desk) => {
    const wrong = filtersOf(
      desk.request,
      { status: requestStates, kind: ['export', 'retention', 'deactivation'] },
      [],
    );
    if (wrong) return wrong;
    const query = queryOf(desk.request);
    const [status, kind] = [query.get('status'), query.get('kind')];
    const rows = desk.data.dataRequests.filter(
      (item) =>
        desk.sees(item.tenantId) &&
        (!status || item.status === status) &&
        (!kind || item.kind === kind),
    );
    return pageOf(desk, rows, (item) => dataRequestView(desk, item));
  }),

  command<FinanceDecision, DataRequestRow>({
    path: '/platform/data-requests/:requestId/decision',
    permission: 'platform.requests.review',
    shape: platformShapes.decision,
    find: (desk) =>
      desk.data.dataRequests.find(
        (item) => item.id === desk.params.requestId && desk.sees(item.tenantId),
      ),
    refusal: (desk, body, row) => {
      const no = decisionProblem(desk, body, row, row.loggedById);
      if (no || body.decision === 'rejected' || row.kind !== 'deactivation') return no;
      const tenant = tenantById(desk.data, row.tenantId);
      if (pendingLifecycle(desk.data, tenant.id)) return conflict('decision', 'state_waiting');
      return nextStates(tenant.state).includes('suspended')
        ? null
        : conflict('decision', 'state_changed');
    },
    run: (desk, body, row) => {
      const tenant = tenantById(desk.data, row.tenantId);
      decide(desk, body, row);
      const changes =
        body.decision === 'approved' && row.kind === 'retention'
          ? differences(
              { retentionMonths: tenant.retentionMonths },
              { retentionMonths: row.retentionMonths! },
            )
          : [];
      note(desk, {
        action: body.decision,
        resource: 'data_request',
        resourceId: row.id,
        resourceName: { en: row.number, bn: row.number },
        tenantId: tenant.id,
        changes,
        reason: body.note,
      });
      if (body.decision === 'rejected') return;
      if (row.kind === 'export') row.outcome = 'package_prepared';
      if (row.kind === 'retention') {
        tenant.retentionMonths = row.retentionMonths!;
        tenant.version += 1;
        row.outcome = 'retention_changed';
      }
      // The review alone closes nobody's school. It asks for a suspension, which another person decides.
      if (row.kind === 'deactivation') {
        ask(desk, tenant, 'suspended', row.reason);
        row.outcome = 'suspension_requested';
      }
    },
    view: (desk, id) =>
      dataRequestView(
        desk,
        desk.data.dataRequests.find((item) => item.id === id)!,
      ),
  }),
];

function ask(desk: Desk, tenant: TenantRow, to: PlatformTenantState, reason: string) {
  const id = newId(desk.data, 'plr');
  desk.data.lifecycle.unshift({
    id,
    version: 1,
    tenantId: tenant.id,
    from: tenant.state,
    to,
    reason: reason.trim(),
    status: 'pending',
    requestedById: desk.me,
    requestedAt: clock.now,
    decidedById: null,
    decidedAt: null,
    note: '',
  });
  note(desk, {
    action: 'requested',
    resource: 'lifecycle',
    resourceId: id,
    resourceName: nameOf(desk, tenant),
    tenantId: tenant.id,
    changes: [{ field: 'state', before: tenant.state, after: to }],
    reason,
  });
  return id;
}
