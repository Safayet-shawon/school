'use client';

import { ReceiptText, ScanBarcode } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SaleQuery } from '@/api/services/inventory';
import type { Sale } from '@/api/types';
import { Button } from '@/design-system/components/button';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { useMoney } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { StatusBadge } from './badges';
import { useChoices } from './names';
import { ListCard, PaperLink } from './parts';
import { useSales } from './queries';
import { saleKeys } from './views';

const states = [
  'pending',
  'completed',
  'partly_returned',
  'returned',
  'voided',
  'failed',
  'cancelled',
] as const;
const methods = ['cash', 'bkash', 'nagad', 'bank'] as const;

export function SalesPage() {
  const t = useTranslations('Inventory.sales');
  const admin = useTranslations('Admin.common');
  const ways = useTranslations('Finance.method');
  const finance = useTranslations('Finance.common');
  const localized = useLocalized();
  const moment = useMoment();
  const money = useMoney();
  const choices = useChoices();
  const can = useCan();
  const list = useUrlList(saleKeys);
  const query = useSales(list.query as SaleQuery);
  // Whoever may only sell gets their own sales, and the page says so.
  const everybody = can('store.report') || can('store.authorize') || can('finance.view');
  const columns: Column<Sale>[] = [
    {
      key: 'number',
      header: t('sale'),
      role: 'lead',
      cell: (row) => (
        <div>
          <PaperLink place="sales" paper={row} />
          <span className="block text-label text-ink-secondary">{moment(row.at)}</span>
        </div>
      ),
    },
    {
      key: 'customer',
      header: t('customer'),
      cell: (row) =>
        row.student ? (
          <div>
            <span className="block">{localized(row.student.name)}</span>
            <span className="block text-label text-ink-secondary">
              {row.student.institutionalId}
            </span>
          </div>
        ) : (
          row.customerName || t('walkIn')
        ),
    },
    { key: 'cashier', header: t('cashier'), cell: (row) => localized(row.cashier) },
    { key: 'method', header: t('method'), cell: (row) => ways(row.method) },
    {
      key: 'total',
      header: t('total'),
      align: 'end',
      cell: (row) => (
        <span>
          <span className="block font-semibold">{money(row.totalMinor)}</span>
          {row.refundedMinor > 0 ? (
            <span className="block text-label text-ink-secondary">
              {t('refunded', { amount: money(row.refundedMinor) })}
            </span>
          ) : null}
        </span>
      ),
    },
    { key: 'status', header: admin('status'), cell: (row) => <StatusBadge status={row.status} /> },
  ];
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t(everybody ? 'about' : 'aboutOwn')}
        action={
          can('store.sell') ? (
            <Button asChild size="lg" className="max-sm:w-full">
              <Link href="/inventory/sell">
                <ScanBarcode aria-hidden />
                {t('sell')}
              </Link>
            </Button>
          ) : null
        }
      />
      <ListCard
        title={t('title')}
        list={list}
        query={query}
        search={t('search')}
        filters={[
          {
            key: 'status',
            label: admin('status'),
            all: admin('allStatuses'),
            options: choices.status(states),
          },
          {
            key: 'method',
            label: t('method'),
            all: t('allMethods'),
            options: methods.map((value) => ({ value, label: ways(value) })),
          },
          { key: 'from', label: finance('from'), kind: 'day', later: true },
          { key: 'to', label: finance('to'), kind: 'day', later: true },
        ]}
        empty={{ icon: ReceiptText, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
        above={
          query.data ? (
            <p className="border-b border-line px-4 py-3 text-label md:px-6">
              {t('totals', {
                count: query.data.totals.count,
                total: money(query.data.totals.totalMinor),
                refunded: money(query.data.totals.refundedMinor),
              })}
            </p>
          ) : null
        }
      />
    </>
  );
}
