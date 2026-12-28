'use client';

import { ClipboardList, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { RequisitionQuery } from '@/api/services/inventory';
import type { Requisition } from '@/api/types';
import { Button } from '@/design-system/components/button';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { useMoney } from '@/shared/finance/use-money';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { StatusBadge } from './badges';
import { useChoices } from './names';
import { ListCard, PaperLink } from './parts';
import { useRequisitions } from './queries';
import { requisitionKeys } from './views';

export function RequisitionsPage() {
  const t = useTranslations('Inventory.requisitions');
  const words = useTranslations('Inventory.department');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const choices = useChoices();
  const can = useCan();
  const list = useUrlList(requisitionKeys);
  const query = useRequisitions(list.query as RequisitionQuery);
  const columns: Column<Requisition>[] = [
    {
      key: 'number',
      header: t('request'),
      role: 'lead',
      cell: (row) => (
        <div>
          <PaperLink place="requisitions" paper={row} />
          <span className="block wrap-anywhere">{row.purpose}</span>
        </div>
      ),
    },
    {
      key: 'department',
      header: t('department'),
      cell: (row) => (
        <div>
          <span className="block">{words(row.department)}</span>
          <span className="block text-label text-ink-secondary">{localized(row.requestedBy)}</span>
        </div>
      ),
    },
    { key: 'needed', header: t('neededOn'), cell: (row) => dates.date(row.neededOn) },
    {
      key: 'estimate',
      header: t('estimate'),
      align: 'end',
      cell: (row) => money(row.estimatedMinor),
    },
    { key: 'status', header: admin('status'), cell: (row) => <StatusBadge status={row.status} /> },
  ];
  const add = can('procurement.request') ? (
    <Button asChild size="lg" className="max-sm:w-full">
      <Link href="/inventory/requisitions/new">
        <Plus aria-hidden />
        {t('add')}
      </Link>
    </Button>
  ) : null;
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} action={add} />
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
            options: choices.status(['draft', 'submitted', 'approved', 'rejected', 'cancelled']),
          },
          {
            key: 'department',
            label: t('department'),
            all: t('allDepartments'),
            options: choices.departments,
          },
        ]}
        empty={{ icon: ClipboardList, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
      />
    </>
  );
}
