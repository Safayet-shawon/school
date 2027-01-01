'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { platformService as service } from '@/api/services/platform';
import { useQueryKeys } from '@/platform/workspace-context';

const useKeys = () => useQueryKeys().admin.platform;
export const usePlatformKey = (name: string, id: string) => useKeys().one(name, id);

/** One hook for every list. The old answer stays in sight while the next one is loading. */
const list =
  <Query extends object, Rows>(
    name: string,
    read: (query: Query, signal?: AbortSignal) => Promise<Rows>,
  ) =>
  (query: Query) =>
    useQuery({
      queryKey: useKeys().list(name, query),
      queryFn: ({ signal }) => read(query, signal),
      placeholderData: keepPreviousData,
    });

const single =
  <Row>(name: string, read: (id: string, signal?: AbortSignal) => Promise<Row>) =>
  (id: string) =>
    useQuery({
      queryKey: useKeys().one(name, id),
      queryFn: ({ signal }) => read(id, signal),
    });

const whole =
  <Row>(name: string, read: (signal?: AbortSignal) => Promise<Row>) =>
  () =>
    useQuery({ queryKey: useKeys().list(name, {}), queryFn: ({ signal }) => read(signal) });

export const usePlatformOverview = list('overview', service.overview);
export const usePlatformOptions = whole('options', service.options);
export const useTenants = list('tenants', service.tenants);
export const useTenant = single('tenants', service.tenant);
export const useLifecycleRequests = list('lifecycle', service.lifecycle);
export const useDataRequests = list('data-requests', service.dataRequests);
export const usePlans = whole('plans', service.plans);
export const useSubscriptions = list('subscriptions', service.subscriptions);
export const useSubscription = single('subscriptions', service.subscription);
export const useInvoices = list('invoices', service.invoices);
export const useInvoice = single('invoices', service.invoice);
export const useTickets = list('tickets', service.tickets);
export const useTicket = single('tickets', service.ticket);
export const useHealth = whole('health', service.health);
export const useOperators = whole('operators', service.operators);
export const useAudit = list('audit', service.audit);
