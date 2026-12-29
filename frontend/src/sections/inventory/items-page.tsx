'use client';

import { Package, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { StockItemQuery } from '@/api/services/inventory';
import type { StockItem } from '@/api/types';
import { Button } from '@/design-system/components/button';
import type { Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { LowBadge, StatusBadge } from './badges';
import { ItemForm } from './item-form';
import { useChoices } from './names';
import { ItemName, ListCard, refOf } from './parts';
import { useStockItems, useStockSetup } from './queries';
import { itemKeys } from './views';

const levels = ['low', 'none', 'not_valued'] as const;

export function ItemsPage() {
  const t = useTranslations('Inventory.items');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const format = useFormat();
  const money = useMoney();
  const choices = useChoices();
  const named = useNamed();
  const can = useCan();
  const setup = useStockSetup().data;
  const list = useUrlList(itemKeys);
  const query = useStockItems(list.query as StockItemQuery);
  const [adding, setAdding] = useState(false);
  const columns: Column<StockItem>[] = [
    {
      key: 'item',
      header: t('item'),
      role: 'lead',
      cell: (row) => <ItemName item={refOf(row)} link />,
    },
    { key: 'category', header: t('category'), cell: (row) => localized(row.category.name) },
    {
      key: 'available',
      header: t('available'),
      align: 'end',
      cell: (row) => (
        <span className="inline-flex flex-wrap items-center justify-end gap-2">
          {row.low ? <LowBadge /> : null}
          <span className="font-semibold">{format.number(row.available)}</span>
        </span>
      ),
    },
    { key: 'onHand', header: t('onHand'), align: 'end', cell: (row) => format.number(row.onHand) },
    {
      key: 'onOrder',
      header: t('onOrder'),
      align: 'end',
      cell: (row) => format.number(row.onOrder),
    },
    {
      key: 'price',
      header: t('price'),
      align: 'end',
      cell: (row) => (row.priceMinor === null ? '—' : money(row.priceMinor)),
    },
    { key: 'value', header: t('value'), align: 'end', cell: (row) => money(row.valueMinor) },
  ];
  if (list.values.status === 'archived') {
    columns.push({
      key: 'status',
      header: admin('status'),
      cell: (row) => <StatusBadge status={row.status} />,
    });
  }
  const add = can('inventory.manage') ? (
    <Button size="lg" className="max-sm:w-full" onClick={() => setAdding(true)}>
      <Plus aria-hidden />
      {t('add')}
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
            key: 'level',
            label: t('level'),
            all: t('allLevels'),
            options: levels.map((value) => ({ value, label: t(`levels.${value}`) })),
          },
          {
            key: 'categoryId',
            label: t('category'),
            all: t('allCategories'),
            options: named(setup?.categories),
          },
          {
            key: 'locationId',
            label: t('store'),
            all: t('allStores'),
            options: named(setup?.locations),
            later: true,
          },
          {
            key: 'kind',
            label: t('kind'),
            all: t('allKinds'),
            options: choices.itemKinds.map(({ value, label }) => ({ value, label })),
            later: true,
          },
          {
            key: 'status',
            label: admin('status'),
            all: admin('allStatuses'),
            options: choices.status(['active', 'archived']),
            later: true,
          },
        ]}
        empty={{ icon: Package, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
        above={
          query.data ? (
            <p className="border-b border-line px-4 py-3 text-label md:px-6">
              {t('totals', {
                value: money(query.data.totals.valueMinor),
                low: query.data.totals.lowCount,
              })}
            </p>
          ) : null
        }
      />
      {adding ? <ItemForm open onOpenChange={setAdding} /> : null}
    </>
  );
}
