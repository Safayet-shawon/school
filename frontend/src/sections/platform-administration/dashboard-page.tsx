'use client';

import { useTranslations } from 'next-intl';
import type { PlatformOverviewQuery } from '@/api/services/platform';
import type { PlatformOverview, PlatformRevenue } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { Figure, Figures } from '@/shared/finance/parts';
import { ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { choicesOf, subscriptionStatuses, tenantStates, usePlanChoices } from './choices';
import { MonthChart } from './month-chart';
import {
  InventedNote,
  LoadingCard,
  StateBadge,
  SubscriptionBadge,
  usePlatformMoney,
} from './parts';
import { usePlatformOptions, usePlatformOverview } from './queries';
import { overviewKeys, overviewQuery } from './views';

/** The whole business at a glance. Every figure leads to the records it was counted from. */
export function PlatformDashboard() {
  const t = useTranslations('Platform');
  const moment = useMoment();
  const plans = usePlanChoices()(usePlatformOptions().data?.plans);
  const list = useUrlList(overviewKeys);
  const query = usePlatformOverview(
    overviewQuery((key) => list.values[key]) as PlatformOverviewQuery,
  );
  return (
    <>
      <PageHeader
        title={t('overview.title')}
        description={
          query.data ? t('overview.asOf', { at: moment(query.data.asOf) }) : t('overview.about')
        }
      />
      <Card className="mb-5">
        <ListToolbar
          filters={[
            {
              key: 'months',
              label: t('overview.months'),
              all: t('overview.lastMonths', { count: 6 }),
              options: ([3, 12] as const).map((count) => ({
                value: String(count),
                label: t('overview.lastMonths', { count }),
              })),
            },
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
          ]}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
        <InventedNote className="px-4 py-3 md:px-6" />
      </Card>
      <QueryView query={query} loading={<LoadingCard />}>
        {(data) => (
          <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
            <Overview data={data} planId={list.values.planId} />
          </div>
        )}
      </QueryView>
    </>
  );
}

function Overview({ data, planId }: { data: PlatformOverview; planId?: string }) {
  const t = useTranslations('Platform');
  const format = useFormat();
  const number = (value: number) => format.number(value);
  const withPlan = (path: string, filters: Record<string, string> = {}) => {
    const query = new URLSearchParams({ ...filters, ...(planId ? { planId } : {}) }).toString();
    return query ? `${path}?${query}` : path;
  };
  const { tenants, subscriptions, revenue, health, tickets, usage } = data;
  const months = usage.map(({ month }) => month);
  return (
    <div className="grid grid-cols-1 gap-6">
      <Figures>
        <Figure
          label={t('overview.tenants')}
          value={number(tenants.total)}
          hint={t('overview.activeOf', { count: tenants.active })}
          href={withPlan('/platform/tenants')}
        />
        <Figure
          label={t('common.activeStudents')}
          value={number(data.students)}
          hint={t('tenant.countOnly')}
          href={withPlan('/platform/tenants', { sort: 'students' })}
        />
        {health ? (
          <Figure
            label={t('overview.health')}
            value={
              health.affected === 0
                ? t('overview.allWell')
                : t('overview.affected', { count: health.affected })
            }
            hint={t('overview.openIncidents', { count: health.openIncidents })}
            href="/platform/operations"
            tone={health.affected > 0 ? 'danger' : 'success'}
          />
        ) : null}
        {tickets ? (
          <Figure
            label={t('overview.openTickets')}
            value={number(tickets.open)}
            hint={t('overview.ticketHint', {
              urgent: number(tickets.urgent),
              unassigned: number(tickets.unassigned),
            })}
            href="/platform/tickets"
          />
        ) : null}
        <Figure
          label={t('overview.waiting')}
          value={number(data.waiting)}
          href="/platform/approvals?status=pending"
        />
        {subscriptions ? (
          <Figure
            label={t('overview.nearLimit')}
            value={number(data.nearLimit)}
            href={withPlan('/platform/subscriptions', { usage: 'near' })}
          />
        ) : null}
      </Figures>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={t('overview.byState')} />
          <Counts
            rows={tenantStates.map((state) => ({
              key: state,
              badge: <StateBadge state={state} />,
              count: tenants[state],
              href: withPlan('/platform/tenants', { state }),
            }))}
          />
        </Card>
        {subscriptions ? (
          <Card>
            <CardHeader title={t('overview.bySubscription')} />
            <Counts
              rows={subscriptionStatuses.map((status) => ({
                key: status,
                badge: <SubscriptionBadge status={status} />,
                count: subscriptions[status],
                href: withPlan('/platform/subscriptions', { status }),
              }))}
            />
          </Card>
        ) : null}
        {revenue?.map((row) => (
          <Revenue key={row.currency} row={row} />
        ))}
        {data.studentTrend.length > 0 ? (
          <Card>
            <CardHeader title={t('common.activeStudents')} description={t('tenant.countOnly')} />
            <MonthChart
              label={t('common.activeStudents')}
              months={data.studentTrend.map(({ month }) => month)}
              series={[
                {
                  name: t('common.activeStudents'),
                  values: data.studentTrend.map(({ value }) => value),
                  fill: 'bg-data-1',
                },
              ]}
              write={number}
            />
          </Card>
        ) : null}
        {months.length > 0
          ? (['ai', 'sms'] as const).map((kind) => (
              <Card key={kind}>
                <CardHeader title={t('usage.trend', { kind: t(`usage.${kind}`) })} />
                <MonthChart
                  label={t('usage.trend', { kind: t(`usage.${kind}`) })}
                  months={months}
                  series={[
                    {
                      name: t(`usage.${kind}`),
                      values: usage.map((item) => item[kind]),
                      fill: 'bg-data-1',
                    },
                  ]}
                  write={number}
                />
              </Card>
            ))
          : null}
      </div>
    </div>
  );
}

function Counts({
  rows,
}: {
  rows: readonly { key: string; badge: React.ReactNode; count: number; href: string }[];
}) {
  const format = useFormat();
  return (
    <ul className="divide-y divide-line border-t border-line">
      {rows.map(({ key, badge, count, href }) => (
        <li key={key}>
          <Link
            href={href}
            className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 hover:bg-canvas md:px-6"
          >
            {badge}
            <span className="font-semibold tabular-nums">{format.number(count)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Revenue({ row }: { row: PlatformRevenue }) {
  const t = useTranslations('Platform');
  const format = useFormat();
  const money = usePlatformMoney();
  const write = (minor: number) => money(Math.round(minor), row.currency);
  const sign = row.currency === 'BDT' ? '৳' : '$';
  return (
    <Card>
      <CardHeader
        title={t('overview.revenue', { currency: t(`currency.${row.currency}`) })}
        description={t('overview.recurring', { amount: write(row.recurringMinor) })}
        action={
          row.outstandingMinor > 0 ? (
            <Link
              href={`/platform/invoices?currency=${row.currency}${row.overdueInvoices > 0 ? '&status=overdue' : ''}`}
              className="inline-flex min-h-11 items-center text-label font-semibold text-primary hover:underline"
            >
              {t('overview.outstanding', { amount: write(row.outstandingMinor) })}
            </Link>
          ) : null
        }
      />
      <MonthChart
        label={t('overview.revenue', { currency: t(`currency.${row.currency}`) })}
        months={row.trend.map(({ month }) => month)}
        series={[
          {
            name: t('overview.invoiced'),
            values: row.trend.map(({ invoicedMinor }) => invoicedMinor),
            fill: 'bg-data-1',
          },
          {
            name: t('overview.collected'),
            values: row.trend.map(({ collectedMinor }) => collectedMinor),
            fill: 'bg-data-2',
          },
        ]}
        write={write}
        short={(minor) =>
          `${sign}${format.number(minor / 100, { notation: 'compact', maximumFractionDigits: 1 })}`
        }
      />
    </Card>
  );
}
