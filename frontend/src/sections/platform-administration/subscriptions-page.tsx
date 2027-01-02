'use client';

import { CalendarClock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SubscriptionQuery } from '@/api/services/platform';
import { useLocalized } from '@/i18n/localized';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { choicesOf, subscriptionStatuses, usePlanChoices } from './choices';
import {
  InventedNote,
  ListCard,
  RowLink,
  SubscriptionBadge,
  useDay,
  usePlatformMoney,
} from './parts';
import { usePlatformOptions, useSubscriptions } from './queries';
import { subscriptionKeys } from './views';

export function SubscriptionsPage() {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const day = useDay();
  const money = usePlatformMoney();
  const plans = usePlanChoices()(usePlatformOptions().data?.plans);
  const list = useUrlList(subscriptionKeys);
  const query = useSubscriptions(list.query as SubscriptionQuery);
  return (
    <>
      <PageHeader title={t('subscriptions.title')} description={t('subscriptions.about')} />
      <ListCard
        title={t('subscriptions.title')}
        list={list}
        query={query}
        search={t('tenants.search')}
        filters={[
          {
            key: 'status',
            label: t('common.status'),
            all: t('common.allStatuses'),
            options: choicesOf(subscriptionStatuses, (value) => t(`subscriptionStatus.${value}`)),
          },
          { key: 'planId', label: t('common.plan'), all: t('common.allPlans'), options: plans },
          {
            key: 'usage',
            label: t('subscriptions.usage'),
            all: t('subscriptions.allUsage'),
            options: [{ value: 'near', label: t('subscriptions.near') }],
            later: true,
          },
          {
            key: 'renewal',
            label: t('subscriptions.renewal'),
            all: t('subscriptions.allRenewals'),
            options: [{ value: 'due', label: t('subscriptions.due') }],
            later: true,
          },
        ]}
        empty={{
          icon: CalendarClock,
          title: t('subscriptions.none'),
          body: t('subscriptions.noneBody'),
        }}
        columns={[
          {
            key: 'tenant',
            header: t('common.institution'),
            role: 'lead',
            cell: (row) => (
              <>
                <RowLink href={`/platform/subscriptions/${row.id}`}>
                  {localized(row.tenant.name)}
                </RowLink>
                <span className="block text-label text-ink-secondary">
                  {localized(row.planName)} · {t(`model.${row.model}`)}
                </span>
              </>
            ),
          },
          {
            key: 'status',
            header: t('common.status'),
            cell: (row) => <SubscriptionBadge status={row.status} />,
          },
          {
            key: 'renews',
            header: t('subscriptions.renewsOn'),
            cell: (row) => (row.status === 'ended' ? '—' : day(row.renewsOn)),
          },
          {
            key: 'next',
            header: t('subscriptions.nextInvoice'),
            align: 'end',
            cell: (row) => money(row.nextTotalMinor, row.terms.currency),
          },
          {
            key: 'outstanding',
            header: t('common.outstanding'),
            align: 'end',
            cell: (row) =>
              row.outstandingMinor.length > 0
                ? row.outstandingMinor
                    .map((item) => money(item.amountMinor, item.currency))
                    .join(' + ')
                : '—',
          },
        ]}
        getKey={(row) => row.id}
      />
      <InventedNote className="mt-4" />
    </>
  );
}
