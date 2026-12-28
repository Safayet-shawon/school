'use client';

import { FileCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { OrderQuery } from '@/api/services/inventory';
import type { PurchaseOrder } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { sumOf } from '@/platform/finance/money';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { StatusBadge } from './badges';
import { useChoices } from './names';
import { ListCard, PaperLink } from './parts';
import { useOrders, useSuppliers } from './queries';
import { partnerKeys } from './views';

const states = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'sent',
  'partially_received',
  'completed',
  'cancelled',
] as const;

export function OrdersPage() {
  const t = useTranslations('Inventory.orders');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const named = useNamed();
  const choices = useChoices();
  const suppliers = useSuppliers({ page: 1, pageSize: 100 }).data;
  const list = useUrlList(partnerKeys);
  const query = useOrders(list.query as OrderQuery);
  const columns: Column<PurchaseOrder>[] = [
    {
      key: 'number',
      header: t('order'),
      role: 'lead',
      cell: (row) => (
        <div>
          <PaperLink place="orders" paper={row} />
          <span className="block">{localized(row.supplier.name)}</span>
        </div>
      ),
    },
    {
      key: 'expected',
      header: t('expectedOn'),
      cell: (row) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          {dates.date(row.expectedOn)}
          {row.late ? <Badge tone="danger">{t('late')}</Badge> : null}
        </span>
      ),
    },
    {
      key: 'open',
      header: t('outstanding'),
      align: 'end',
      cell: (row) => format.number(sumOf(row.lines, (line) => line.outstanding)),
    },
    { key: 'total', header: t('total'), align: 'end', cell: (row) => money(row.totalMinor) },
    { key: 'status', header: admin('status'), cell: (row) => <StatusBadge status={row.status} /> },
  ];
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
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
            key: 'supplierId',
            label: t('supplier'),
            all: t('allSuppliers'),
            options: named(suppliers?.items),
          },
        ]}
        empty={{ icon: FileCheck, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
      />
    </>
  );
}
