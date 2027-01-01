'use client';

import { useTranslations } from 'next-intl';
import type { AssetGroup, AssetOverview } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { Figure, Figures } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { QueryView } from '@/shared/shell/query-view';
import { EventLine, LoadingCard, useAssetPath } from './parts';
import { useAssetOverview } from './queries';
import { WorkEntry } from './work-entry';

const more =
  'inline-flex min-h-11 items-center text-label font-semibold text-primary hover:underline';

/** Every figure is counted from the register and opens the assets it was counted from. */
export function AssetHome() {
  const t = useTranslations('Assets.home');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={useAssetOverview()} loading={<LoadingCard />}>
        {(data) => <Overview data={data} />}
      </QueryView>
    </>
  );
}

function Overview({ data }: { data: AssetOverview }) {
  const t = useTranslations('Assets.home');
  const format = useFormat();
  const money = useMoney();
  const path = useAssetPath();
  const { values } = data;
  const register = (filter = '') => path(`/register${filter}`);
  const figure = (
    key:
      | 'registered'
      | 'inUse'
      | 'available'
      | 'assigned'
      | 'unassigned'
      | 'maintenance'
      | 'damaged'
      | 'missing'
      | 'verificationDue'
      | 'disposalsWaiting',
    href: string,
    alarming = false,
  ) => (
    <Figure
      key={key}
      label={t(key)}
      value={format.number(data[key])}
      href={href}
      tone={alarming && data[key] > 0 ? 'danger' : undefined}
    />
  );
  return (
    <div className="grid grid-cols-1 gap-6">
      <Figures>
        {figure('registered', register())}
        {figure('inUse', register('?status=in_use'))}
        {figure('available', register('?status=available'))}
        {figure('maintenance', register('?status=maintenance'))}
        {figure('assigned', register('?custody=assigned'))}
        {figure('unassigned', register('?custody=unassigned'))}
        {figure('damaged', register('?status=damaged'), true)}
        {figure('missing', register('?status=missing'), true)}
        {figure('verificationDue', register('?verification=due'))}
        {figure('disposalsWaiting', path('/disposals?status=requested'))}
      </Figures>
      {values ? (
        <div className="grid gap-3 lg:grid-cols-3">
          <Figure
            label={t('cost')}
            value={money(values.costMinor)}
            hint={t('withoutCost', { count: values.withoutCost })}
            href={register('?sort=value')}
          />
          <Figure
            label={t('estimated')}
            value={money(values.estimatedValueMinor)}
            hint={t('estimateHint')}
          />
          <Figure
            label={t('maintenanceCost')}
            value={money(values.maintenanceMinor)}
            hint={t('maintenanceCostHint')}
            href={path('/maintenance?status=completed')}
          />
        </div>
      ) : null}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={t('upcoming')}
            action={
              <Link href={path('/maintenance')} className={more}>
                {t('allMaintenance')}
              </Link>
            }
          />
          {data.upcoming.length === 0 ? (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('upcomingNone')}</p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {data.upcoming.map((job) => (
                <li key={job.id} className="px-4 py-4 md:px-6">
                  <WorkEntry job={job} readOnly />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader
            title={t('recent')}
            action={
              <Link href={path('/history')} className={more}>
                {t('allHistory')}
              </Link>
            }
          />
          {data.recent.length === 0 ? (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('recentNone')}</p>
          ) : (
            <EventLine events={data.recent.slice(0, 5)} label={t('recent')} named />
          )}
        </Card>
      </div>
      <section aria-labelledby="asset-groups">
        <h2 id="asset-groups" className="mb-3 text-heading font-semibold">
          {t('groups')}
        </h2>
        <PageTabs
          label={t('groups')}
          tabs={(
            [
              ['byCategory', 'categoryId'],
              ['byDepartment', 'department'],
              ['byCampus', 'campusId'],
              ['byRoom', 'roomId'],
            ] as const
          ).map(([key, filter]) => ({
            value: key,
            label: t(key),
            content: (
              <Groups
                caption={t(key)}
                rows={data[key]}
                href={(id) => register(`?${filter}=${encodeURIComponent(id)}`)}
              />
            ),
          }))}
        />
      </section>
    </div>
  );
}

function Groups({
  caption,
  rows,
  href,
}: {
  caption: string;
  rows: AssetGroup[];
  href: (id: string) => string;
}) {
  const t = useTranslations('Assets.home');
  const common = useTranslations('Assets.common');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const amounts = rows.some((row) => row.costMinor !== null);
  const columns: Column<AssetGroup>[] = [
    {
      key: 'name',
      header: t('group'),
      role: 'lead',
      cell: (row) =>
        row.name && row.id ? (
          <Link href={href(row.id)} className={more}>
            {localized(row.name)}
          </Link>
        ) : (
          <span className="font-semibold">{t('noRoom')}</span>
        ),
    },
    { key: 'assets', header: t('count'), align: 'end', cell: (row) => format.number(row.assets) },
    ...(amounts
      ? ([
          {
            key: 'cost',
            header: common('cost'),
            align: 'end',
            cell: (row) => (row.costMinor === null ? '' : money(row.costMinor)),
          },
          {
            key: 'value',
            header: common('value'),
            align: 'end',
            cell: (row) => (row.estimatedValueMinor === null ? '' : money(row.estimatedValueMinor)),
          },
        ] satisfies Column<AssetGroup>[])
      : []),
  ];
  return (
    <Card>
      <DataTable caption={caption} columns={columns} rows={rows} getKey={(row) => row.id} />
    </Card>
  );
}
