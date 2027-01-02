import { api } from '../client';
import type {
  FinanceCommand,
  FinanceDecision,
  FinanceReasonCommand,
  PlatformAuditResource,
  PlatformConfigurationInput,
  PlatformCurrency,
  PlatformDataRequestInput,
  PlatformDataRequestKind,
  PlatformEntitlementInput,
  PlatformIncidentInput,
  PlatformIncidentUpdateInput,
  PlatformInvoiceStatus,
  PlatformLifecycleInput,
  PlatformOperatorInput,
  PlatformPaymentInput,
  PlatformPlanChange,
  PlatformPlanInput,
  PlatformRequestStatus,
  PlatformSubscriptionStatus,
  PlatformTenantInput,
  PlatformTenantState,
  PlatformTermsInput,
  PlatformTicketInput,
  PlatformTicketPriority,
  PlatformTicketStatus,
  PlatformUsageInput,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
  q?: string;
}
export interface PlatformOverviewQuery {
  months?: 3 | 6 | 12;
  state?: PlatformTenantState;
  planId?: string;
}
export interface TenantQuery extends Paging {
  state?: PlatformTenantState;
  planId?: string;
  subscription?: PlatformSubscriptionStatus;
  sort?: 'name' | 'newest' | 'students';
}
export interface PlatformRequestQuery extends Omit<Paging, 'q'> {
  status?: PlatformRequestStatus;
  kind?: PlatformDataRequestKind;
}
export interface SubscriptionQuery extends Paging {
  status?: PlatformSubscriptionStatus;
  planId?: string;
  usage?: 'near';
  renewal?: 'due';
}
export interface PlatformInvoiceQuery extends Paging {
  status?: PlatformInvoiceStatus;
  currency?: PlatformCurrency;
}
export interface TicketQuery extends Paging {
  status?: PlatformTicketStatus;
  priority?: PlatformTicketPriority;
  assignee?: string;
}
export interface PlatformAuditQuery extends Paging {
  resource?: PlatformAuditResource;
  operatorId?: string;
  tenantId?: string;
  from?: string;
  to?: string;
}

type Signal = AbortSignal | undefined;

/** The control plane of Zerosoft26. Every address starts with /platform and none leads to a school. */
export const platformService = {
  overview: (query: PlatformOverviewQuery, signal?: Signal) =>
    api.get('/platform/overview', { query, signal }),
  options: (signal?: Signal) => api.get('/platform/options', { signal }),

  tenants: (query: TenantQuery, signal?: Signal) => api.get('/platform/tenants', { query, signal }),
  tenant: (tenantId: string, signal?: Signal) =>
    api.get('/platform/tenants/{tenantId}', { path: { tenantId }, signal }),
  onboard: (body: PlatformTenantInput) => api.post('/platform/tenants', { body }),
  configure: (tenantId: string, body: PlatformConfigurationInput) =>
    api.put('/platform/tenants/{tenantId}/configuration', { path: { tenantId }, body }),
  entitle: (tenantId: string, body: PlatformEntitlementInput) =>
    api.put('/platform/tenants/{tenantId}/entitlements', { path: { tenantId }, body }),
  askLifecycle: (tenantId: string, body: PlatformLifecycleInput) =>
    api.post('/platform/tenants/{tenantId}/lifecycle-requests', { path: { tenantId }, body }),
  logDataRequest: (tenantId: string, body: PlatformDataRequestInput) =>
    api.post('/platform/tenants/{tenantId}/data-requests', { path: { tenantId }, body }),
  lifecycle: (query: PlatformRequestQuery, signal?: Signal) =>
    api.get('/platform/lifecycle-requests', { query, signal }),
  decideLifecycle: (requestId: string, body: FinanceDecision) =>
    api.post('/platform/lifecycle-requests/{requestId}/decision', { path: { requestId }, body }),
  dataRequests: (query: PlatformRequestQuery, signal?: Signal) =>
    api.get('/platform/data-requests', { query, signal }),
  decideDataRequest: (requestId: string, body: FinanceDecision) =>
    api.post('/platform/data-requests/{requestId}/decision', { path: { requestId }, body }),

  plans: (signal?: Signal) => api.get('/platform/plans', { signal }),
  createPlan: (body: PlatformPlanInput) => api.post('/platform/plans', { body }),
  changePlan: (planId: string, body: PlatformPlanChange) =>
    api.put('/platform/plans/{planId}', { path: { planId }, body }),
  subscriptions: (query: SubscriptionQuery, signal?: Signal) =>
    api.get('/platform/subscriptions', { query, signal }),
  subscription: (subscriptionId: string, signal?: Signal) =>
    api.get('/platform/subscriptions/{subscriptionId}', { path: { subscriptionId }, signal }),
  changeTerms: (subscriptionId: string, body: PlatformTermsInput) =>
    api.put('/platform/subscriptions/{subscriptionId}', { path: { subscriptionId }, body }),
  renew: (subscriptionId: string, body: FinanceCommand) =>
    api.post('/platform/subscriptions/{subscriptionId}/renewal', {
      path: { subscriptionId },
      body,
    }),
  simulateUsage: (subscriptionId: string, body: PlatformUsageInput) =>
    api.post('/platform/subscriptions/{subscriptionId}/usage', { path: { subscriptionId }, body }),
  invoices: (query: PlatformInvoiceQuery, signal?: Signal) =>
    api.get('/platform/invoices', { query, signal }),
  invoice: (invoiceId: string, signal?: Signal) =>
    api.get('/platform/invoices/{invoiceId}', { path: { invoiceId }, signal }),
  pay: (invoiceId: string, body: PlatformPaymentInput) =>
    api.post('/platform/invoices/{invoiceId}/payments', { path: { invoiceId }, body }),
  voidInvoice: (invoiceId: string, body: FinanceReasonCommand) =>
    api.post('/platform/invoices/{invoiceId}/void', { path: { invoiceId }, body }),

  tickets: (query: TicketQuery, signal?: Signal) => api.get('/platform/tickets', { query, signal }),
  ticket: (ticketId: string, signal?: Signal) =>
    api.get('/platform/tickets/{ticketId}', { path: { ticketId }, signal }),
  changeTicket: (ticketId: string, body: PlatformTicketInput) =>
    api.put('/platform/tickets/{ticketId}', { path: { ticketId }, body }),
  health: (signal?: Signal) => api.get('/platform/health', { signal }),
  openIncident: (body: PlatformIncidentInput) => api.post('/platform/incidents', { body }),
  updateIncident: (incidentId: string, body: PlatformIncidentUpdateInput) =>
    api.post('/platform/incidents/{incidentId}/updates', { path: { incidentId }, body }),
  operators: (signal?: Signal) => api.get('/platform/operators', { signal }),
  changeOperator: (operatorId: string, body: PlatformOperatorInput) =>
    api.put('/platform/operators/{operatorId}', { path: { operatorId }, body }),
  audit: (query: PlatformAuditQuery, signal?: Signal) =>
    api.get('/platform/audit', { query, signal }),
};
