'use client';

import { Printer } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AssetQuery } from '@/api/services/assets';
import type { Asset } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { BackLink } from '@/shared/finance/parts';
import { useDates } from '@/shared/forms/use-dates';
import { ListPagination, ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { Barcode } from './barcode';
import { useAssetPath, useCustodianName, usePlaceName } from './parts';
import { useAssets } from './queries';
import { useRegisterFilters } from './register-page';
import { registerKeys, sheetSize } from './views';

/** The register on paper, as a list for the file and as labels for the assets. */
export function PrintPage({ today }: { today: string }) {
  const t = useTranslations('Assets');
  const common = useTranslations('Common');
  const path = useAssetPath();
  const list = useUrlList(registerKeys);
  const query = useAssets({ ...list.query, pageSize: sheetSize } as AssetQuery);
  return (
    <>
      <div className="print:hidden">
        <BackLink href={path('/register')}>{t('register.title')}</BackLink>
        <PageHeader
          title={t('print.title')}
          description={
            query.data
              ? t('print.about', { count: query.data.pageInfo.total, most: sheetSize })
              : undefined
          }
          action={
            <Button onClick={() => window.print()} disabled={!query.data?.items.length}>
              <Printer aria-hidden />
              {t('common.print')}
            </Button>
          }
        />
        <Card className="mb-4">
          <ListToolbar
            search={{
              value: list.search,
              onChange: list.setSearch,
              label: t('common.search'),
            }}
            filters={useRegisterFilters(list.values.campusId)}
            values={list.values}
            onChange={list.setValue}
            onClear={list.filtered ? list.clear : undefined}
          />
        </Card>
      </div>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {({ items, pageInfo }) =>
          items.length === 0 ? (
            <Card>
              <StateMessage
                icon={Printer}
                title={t('print.empty')}
                description={t('print.emptyBody')}
              />
            </Card>
          ) : (
            <div className="print:[&_[role=tablist]]:hidden">
              <PageTabs
                label={t('print.title')}
                tabs={[
                  {
                    value: 'list',
                    label: t('print.list'),
                    content: <Sheet rows={items} today={today} />,
                  },
                  { value: 'labels', label: t('print.labels'), content: <Labels rows={items} /> },
                ]}
              />
              <div className="print:hidden">
                <ListPagination pageInfo={pageInfo} onPageChange={list.setPage} />
              </div>
            </div>
          )
        }
      </QueryView>
    </>
  );
}

function Sheet({ rows, today }: { rows: Asset[]; today: string }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const dates = useDates();
  const { institution } = useWorkspace();
  const placeName = usePlaceName();
  const custodian = useCustodianName();
  const title = t('print.sheet', { name: localized(institution.name) });
  const heads = [
    t('common.tag'),
    t('common.asset'),
    t('detail.serial'),
    t('common.where'),
    t('common.holder'),
    t('common.status'),
  ];
  return (
    <Card className="wide-sheet overflow-hidden print:border-0 print:shadow-none">
      <div className="px-4 py-4 md:px-6 print:px-0">
        <h2 className="text-heading font-semibold">{title}</h2>
        <p className="text-label text-ink-secondary">
          {t('print.on', { date: dates.date(today) })}
        </p>
      </div>
      {/* Wide on purpose: this is how it looks on paper. On a phone it scrolls by itself. */}
      <div
        role="region"
        aria-label={title}
        tabIndex={0}
        className="overflow-x-auto print:overflow-visible"
      >
        <table className="w-full min-w-3xl border-collapse text-left text-label print:min-w-0 print:text-caption">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-y border-line-strong">
              {heads.map((head) => (
                <th key={head} scope="col" className="px-3 py-2 font-semibold">
                  {head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="break-inside-avoid border-b border-line align-top">
                <th scope="row" className="px-3 py-2 font-semibold whitespace-nowrap">
                  {row.tag}
                </th>
                <td className="px-3 py-2">{localized(row.name)}</td>
                <td className="px-3 py-2">{row.serialNumber}</td>
                <td className="px-3 py-2">{placeName(row.place)}</td>
                <td className="px-3 py-2">{row.custody ? custodian(row.custody) : ''}</td>
                <td className="px-3 py-2">{t(`status.${row.status}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Labels({ rows }: { rows: Asset[] }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const { institution } = useWorkspace();
  return (
    <ul
      aria-label={t('print.labels')}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-3 print:gap-2"
    >
      {rows.map((row) => (
        <li
          key={row.id}
          className="text-black grid break-inside-avoid gap-1.5 rounded-control border border-line-strong bg-white p-3"
        >
          <span className="text-caption">{localized(institution.name)}</span>
          <span className="text-label font-semibold">{localized(row.name)}</span>
          <Barcode text={row.tag} label={t('print.barcode', { tag: row.tag })} />
          <span className="text-center font-semibold tracking-wider">{row.tag}</span>
        </li>
      ))}
    </ul>
  );
}
