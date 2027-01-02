'use client';

import { Building2, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { TenantQuery } from '@/api/services/platform';
import type { PlatformTenant } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { choicesOf, subscriptionStatuses, tenantStates, usePlanChoices } from './choices';
import { ListCard, StateBadge, SubscriptionBadge, TenantLink, useDay, useMay } from './parts';
import { usePlatformOptions, useTenants } from './queries';
import { tenantKeys } from './views';

/** Every institution this operator may look after. */
export function TenantsPage() {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const format = useFormat();
  const day = useDay();
  const may = useMay();
  const plans = usePlanChoices()(usePlatformOptions().data?.plans);
  const list = useUrlList(tenantKeys);
  const query = useTenants(list.query as TenantQuery);
  const billing = may('platform.billing.view');
  const columns: Column<PlatformTenant>[] = [
    {
      key: 'name',
      header: t('common.institution'),
      role: 'lead',
      cell: (row) => <TenantLink tenant={row} below={localized(row.address)} />,
    },
    {
      key: 'state',
      header: t('common.state'),
      cell: (row) => (
        <span className="inline-flex flex-wrap gap-1.5">
          <StateBadge state={row.state} />
          {row.pendingState ? <Badge tone="warning">{t('tenants.waiting')}</Badge> : null}
        </span>
      ),
    },
    {
      key: 'plan',
      header: t('common.plan'),
      cell: (row) => (
        <span>
          {localized(row.planName)}
          {row.trialEndsOn && row.state === 'trial' ? (
            <span className="block text-label text-ink-secondary">
              {t('tenants.trialUntil', { day: day(row.trialEndsOn) })}
            </span>
          ) : null}
        </span>
      ),
    },
    ...(billing
      ? [
          {
            key: 'subscription',
            header: t('common.subscription'),
            cell: (row: PlatformTenant) =>
              row.subscriptionStatus ? <SubscriptionBadge status={row.subscriptionStatus} /> : null,
          },
        ]
      : []),
    {
      key: 'students',
      header: t('common.activeStudents'),
      align: 'end',
      cell: (row) => format.number(row.activeStudents),
    },
  ];
  return (
    <>
      <PageHeader
        title={t('tenants.title')}
        description={t('tenants.about')}
        action={
          may('platform.institutions.manage') ? (
            <Button asChild>
              <Link href="/platform/tenants/new">
                <Plus aria-hidden />
                {t('tenants.add')}
              </Link>
            </Button>
          ) : null
        }
      />
      <ListCard
        title={t('tenants.title')}
        list={list}
        query={query}
        search={t('tenants.search')}
        filters={[
          {
            key: 'state',
            label: t('common.state'),
            all: t('common.allStates'),
            options: choicesOf(tenantStates, (value) => t(`state.${value}`)),
          },
          ...(plans.length > 0
            ? [
                {
                  key: 'planId',
                  label: t('common.plan'),
                  all: t('common.allPlans'),
                  options: plans,
                },
              ]
            : []),
          ...(billing
            ? [
                {
                  key: 'subscription',
                  label: t('common.subscription'),
                  all: t('common.allSubscriptions'),
                  options: choicesOf(subscriptionStatuses, (value) =>
                    t(`subscriptionStatus.${value}`),
                  ),
                  later: true,
                },
              ]
            : []),
          {
            key: 'sort',
            label: t('common.sort'),
            all: t('tenants.sort.name'),
            options: choicesOf(['newest', 'students'] as const, (value) =>
              t(`tenants.sort.${value}`),
            ),
            later: true,
          },
        ]}
        empty={{ icon: Building2, title: t('tenants.none'), body: t('tenants.noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
      />
    </>
  );
}
