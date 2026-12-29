'use client';

import { Scale } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { QuotationQuery } from '@/api/services/inventory';
import type { QuotationRequest } from '@/api/types';
import type { Column } from '@/design-system/components/data-table';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { StatusBadge } from './badges';
import { useChoices } from './names';
import { ListCard, PaperLink } from './parts';
import { useQuotationRequests } from './queries';
import { statusKeys } from './views';

export function QuotationsPage() {
  const t = useTranslations('Inventory.quotations');
  const admin = useTranslations('Admin.common');
  const format = useFormat();
  const dates = useDates();
  const choices = useChoices();
  const list = useUrlList(statusKeys);
  const query = useQuotationRequests(list.query as QuotationQuery);
  const columns: Column<QuotationRequest>[] = [
    {
      key: 'number',
      header: t('request'),
      role: 'lead',
      cell: (row) => (
        <div>
          <PaperLink place="quotations" paper={row} />
          <span className="block wrap-anywhere">{row.purpose}</span>
        </div>
      ),
    },
    {
      key: 'for',
      header: t('forRequest'),
      cell: (row) => <PaperLink place="requisitions" paper={row.requisition} />,
    },
    {
      key: 'answers',
      header: t('answers'),
      cell: (row) =>
        t('answersOf', {
          count: format.number(row.quotations.length),
          asked: format.number(row.suppliers.length),
        }),
    },
    { key: 'closes', header: t('closesOn'), cell: (row) => dates.date(row.closesOn) },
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
            options: choices.status(['open', 'selection_submitted', 'approved', 'cancelled']),
          },
        ]}
        empty={{ icon: Scale, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
      />
    </>
  );
}
