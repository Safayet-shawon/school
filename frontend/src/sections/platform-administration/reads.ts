import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type {
  PlatformAuditQuery,
  PlatformInvoiceQuery,
  PlatformOverviewQuery,
  PlatformRequestQuery,
  SubscriptionQuery,
  TenantQuery,
  TicketQuery,
} from '@/api/services/platform';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server can prepare. The names are the ones in `queries.ts`. */
export function platformReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin.platform;
  const list = (name: string, query: object, queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey: keys.list(name, query),
    queryFn,
  });
  const one = (name: string, id: string, queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey: keys.one(name, id),
    queryFn,
  });
  return {
    overview: (query: PlatformOverviewQuery) =>
      list('overview', query, () => serverGet('/platform/overview', { query })),
    options: list('options', {}, () => serverGet('/platform/options')),
    tenants: (query: TenantQuery) =>
      list('tenants', query, () => serverGet('/platform/tenants', { query })),
    tenant: (tenantId: string) =>
      one('tenants', tenantId, () =>
        serverGet('/platform/tenants/{tenantId}', { path: { tenantId } }),
      ),
    lifecycle: (query: PlatformRequestQuery) =>
      list('lifecycle', query, () => serverGet('/platform/lifecycle-requests', { query })),
    plans: list('plans', {}, () => serverGet('/platform/plans')),
    subscriptions: (query: SubscriptionQuery) =>
      list('subscriptions', query, () => serverGet('/platform/subscriptions', { query })),
    subscription: (subscriptionId: string) =>
      one('subscriptions', subscriptionId, () =>
        serverGet('/platform/subscriptions/{subscriptionId}', { path: { subscriptionId } }),
      ),
    invoices: (query: PlatformInvoiceQuery) =>
      list('invoices', query, () => serverGet('/platform/invoices', { query })),
    invoice: (invoiceId: string) =>
      one('invoices', invoiceId, () =>
        serverGet('/platform/invoices/{invoiceId}', { path: { invoiceId } }),
      ),
    tickets: (query: TicketQuery) =>
      list('tickets', query, () => serverGet('/platform/tickets', { query })),
    ticket: (ticketId: string) =>
      one('tickets', ticketId, () =>
        serverGet('/platform/tickets/{ticketId}', { path: { ticketId } }),
      ),
    health: list('health', {}, () => serverGet('/platform/health')),
    operators: list('operators', {}, () => serverGet('/platform/operators')),
    audit: (query: PlatformAuditQuery) =>
      list('audit', query, () => serverGet('/platform/audit', { query })),
  };
}
