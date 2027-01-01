'use client';

import { useTranslations } from 'next-intl';
import type {
  PlatformAuditResource,
  PlatformDataRequestKind,
  PlatformInterval,
  PlatformInvoiceStatus,
  PlatformPaymentMethod,
  PlatformPlan,
  PlatformRequestStatus,
  PlatformSubscriptionStatus,
  PlatformTenantState,
  PlatformTicketPriority,
  PlatformTicketStatus,
} from '@/api/types';
import { useLocalized } from '@/i18n/localized';

export const tenantStates: readonly PlatformTenantState[] = [
  'trial',
  'active',
  'suspended',
  'archived',
];
export const subscriptionStatuses: readonly PlatformSubscriptionStatus[] = [
  'trialing',
  'active',
  'past_due',
  'paused',
  'ended',
];
export const invoiceStatuses: readonly PlatformInvoiceStatus[] = [
  'open',
  'overdue',
  'paid',
  'void',
];
export const requestStatuses: readonly PlatformRequestStatus[] = [
  'pending',
  'approved',
  'rejected',
];
export const requestKinds: readonly PlatformDataRequestKind[] = [
  'export',
  'retention',
  'deactivation',
];
export const ticketStatuses: readonly PlatformTicketStatus[] = [
  'open',
  'in_progress',
  'waiting',
  'resolved',
  'closed',
];
export const ticketPriorities: readonly PlatformTicketPriority[] = [
  'low',
  'normal',
  'high',
  'urgent',
];
export const intervals: readonly PlatformInterval[] = ['monthly', 'yearly'];
export const paymentMethods: readonly PlatformPaymentMethod[] = ['bank', 'card', 'mobile_banking'];
export const auditResources: readonly PlatformAuditResource[] = [
  'tenant',
  'configuration',
  'entitlements',
  'lifecycle',
  'data_request',
  'plan',
  'subscription',
  'invoice',
  'usage',
  'ticket',
  'incident',
  'operator',
];
export const timeZones = ['Asia/Dhaka', 'Asia/Kolkata', 'Asia/Dubai', 'UTC'] as const;

/** Turns a list of codes into choices, with the words of one group of translations. */
export const choicesOf = <T extends string>(values: readonly T[], label: (value: T) => string) =>
  values.map((value) => ({ value, label: label(value) }));

export function usePlanChoices() {
  const localized = useLocalized();
  return (plans: readonly PlatformPlan[] = []) =>
    plans.map(({ id, name }) => ({ value: id, label: localized(name) }));
}

export function useLanguageChoices() {
  const t = useTranslations('Platform.common');
  return [
    { value: 'bn', label: t('bangla') },
    { value: 'en', label: t('english') },
  ];
}
