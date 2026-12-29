'use client';

import { ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { SupplierInvoiceQuery } from '@/api/services/inventory';
import type { SupplierInvoice } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { StatusBadge } from './badges';
import { useChoices } from './names';
import { ListCard, PaperLink } from './parts';
import { useSupplierInvoices, useSuppliers } from './queries';
import { partnerKeys } from './views';

const states = ['waiting', 'rejected', 'unpaid', 'partially_paid', 'paid'] as const;

/** Invoices of suppliers. The store matches them, the accountant pays them from the same list. */
export function InvoicesPage() {
  const t = useTranslations('Inventory.invoices');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const named = useNamed();
  const choices = useChoices();
  const suppliers = useSuppliers({ page: 1, pageSize: 100 }).data;
  const list = useUrlList(partnerKeys);
  const query = useSupplierInvoices(list.query as SupplierInvoiceQuery);
  const columns: Column<SupplierInvoice>[] = [
    {
      key: 'number',
      header: t('invoice'),
      role: 'lead',
      cell: (row) => (
        <div>
          <PaperLink place="invoices" paper={row} />
          <span className="block">{localized(row.supplier.name)}</span>
          <span className="block text-label text-ink-secondary">
            {t('theirs', { number: row.supplierNumber })}
          </span>
        </div>
      ),
    },
    { key: 'due', header: t('dueOn'), cell: (row) => dates.date(row.dueOn) },
    { key: 'claimed', header: t('claimed'), align: 'end', cell: (row) => money(row.claimedMinor) },
    {
      key: 'open',
      header: t('due'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.dueMinor)}</span>,
    },
    {
      key: 'status',
      header: admin('status'),
      cell: (row) => (
        <span className="inline-flex flex-wrap gap-1.5">
          <StatusBadge status={row.status} />
          {row.status === 'waiting' && !row.matched ? (
            <Badge tone="danger">{t('differs')}</Badge>
          ) : null}
        </span>
      ),
    },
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
        empty={{ icon: ReceiptText, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
        above={
          query.data ? (
            <p className="border-b border-line px-4 py-3 text-label md:px-6">
              {t('totals', {
                due: money(query.data.totals.dueMinor),
                waiting: query.data.totals.waiting,
              })}
            </p>
          ) : null
        }
      />
    </>
  );
}
