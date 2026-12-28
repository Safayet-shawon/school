'use client';

import { Building2, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { SupplierQuery } from '@/api/services/inventory';
import type { Supplier } from '@/api/types';
import { Button } from '@/design-system/components/button';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useMoney } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { StatusBadge } from './badges';
import { useChoices } from './names';
import { ListCard, PaperLink } from './parts';
import { useSuppliers } from './queries';
import { SupplierForm } from './supplier-forms';
import { statusKeys } from './views';

export function SuppliersPage() {
  const t = useTranslations('Inventory.suppliers');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const choices = useChoices();
  const can = useCan();
  const list = useUrlList(statusKeys);
  const query = useSuppliers(list.query as SupplierQuery);
  const [adding, setAdding] = useState(false);
  const columns: Column<Supplier>[] = [
    {
      key: 'name',
      header: t('supplier'),
      role: 'lead',
      cell: (row) => (
        <PaperLink place="suppliers" paper={row}>
          {localized(row.name)}
        </PaperLink>
      ),
    },
    {
      key: 'contact',
      header: t('contact'),
      cell: (row) => (
        <div>
          <span className="block">{row.contactPerson}</span>
          <a
            href={`tel:${row.phone}`}
            className="inline-flex min-h-11 items-center text-label text-primary hover:underline md:min-h-0"
          >
            {row.phone}
          </a>
        </div>
      ),
    },
    {
      key: 'orders',
      header: t('openOrders'),
      align: 'end',
      cell: (row) => format.number(row.openOrders),
    },
    {
      key: 'balance',
      header: t('balance'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.balanceMinor)}</span>,
    },
    { key: 'status', header: admin('status'), cell: (row) => <StatusBadge status={row.status} /> },
  ];
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          can('procurement.manage') ? (
            <Button size="lg" className="max-sm:w-full" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              {t('add')}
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
            options: choices.status(['active', 'archived']),
          },
        ]}
        empty={{ icon: Building2, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
      />
      {adding ? <SupplierForm onClose={() => setAdding(false)} /> : null}
    </>
  );
}
