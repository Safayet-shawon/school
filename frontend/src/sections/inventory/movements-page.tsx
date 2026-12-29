'use client';

import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { MovementQuery } from '@/api/services/inventory';
import type { StockMovement, StockSource } from '@/api/types';
import type { Column } from '@/design-system/components/data-table';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useMoney } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { useChoices } from './names';
import { ItemName, ListCard, PaperLink } from './parts';
import type { Place } from './paths';
import { useMovements, useStockSetup } from './queries';
import { movementKeys } from './views';

/** "+5" or "−3", so that the direction does not depend on a colour. */
export function useSigned() {
  const format = useFormat();
  return (count: number) =>
    count === 0 ? format.number(0) : `${count > 0 ? '+' : '−'}${format.number(Math.abs(count))}`;
}

const pages: Partial<Record<StockSource['kind'], Place>> = {
  supplier_invoice: 'invoices',
  adjustment: 'adjustments',
  sale: 'sales',
};

/** The paper a movement comes from. Some papers have no page of their own. */
export function SourceLink({ source }: { source: StockSource }) {
  const place = pages[source.kind];
  return place ? <PaperLink place={place} paper={source} /> : <span>{source.number}</span>;
}

export function MovementsPage() {
  const t = useTranslations('Inventory.movements');
  const kinds = useTranslations('Inventory.movement');
  const items = useTranslations('Inventory.items');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const money = useMoney();
  const choices = useChoices();
  const named = useNamed();
  const signed = useSigned();
  const setup = useStockSetup().data;
  const list = useUrlList(movementKeys);
  const query = useMovements(list.query as MovementQuery);
  const columns: Column<StockMovement>[] = [
    {
      key: 'item',
      header: items('item'),
      role: 'lead',
      cell: (row) => <ItemName item={row.item} link />,
    },
    {
      key: 'kind',
      header: t('what'),
      cell: (row) => (
        <div>
          <span className="block">{kinds(row.kind)}</span>
          <span className="block text-label text-ink-secondary">{moment(row.at)}</span>
        </div>
      ),
    },
    { key: 'store', header: items('store'), cell: (row) => localized(row.location.name) },
    {
      key: 'quantity',
      header: t('change'),
      align: 'end',
      cell: (row) => (
        <span
          className={cn(
            'font-semibold',
            row.quantity > 0 && 'text-success',
            row.quantity < 0 && 'text-danger',
          )}
        >
          {signed(row.quantity)}
        </span>
      ),
    },
    {
      key: 'balance',
      header: t('balance'),
      align: 'end',
      cell: (row) => format.number(row.balance),
    },
    {
      key: 'value',
      header: items('value'),
      align: 'end',
      cell: (row) => (row.valueMinor === null ? items('costOpen') : money(row.valueMinor)),
    },
    {
      key: 'source',
      header: t('source'),
      cell: (row) => (
        <div>
          <SourceLink source={row.source} />
          <span className="block text-label text-ink-secondary">{localized(row.by)}</span>
          {row.note ? <span className="block text-label wrap-anywhere">{row.note}</span> : null}
        </div>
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
          { key: 'kind', label: t('what'), all: t('allKinds'), options: choices.movementKinds },
          {
            key: 'locationId',
            label: items('store'),
            all: items('allStores'),
            options: named(setup?.locations),
          },
          { key: 'from', label: t('from'), kind: 'day', later: true },
          { key: 'to', label: t('to'), kind: 'day', later: true },
        ]}
        empty={{ icon: History, title: t('none'), body: t('noneBody') }}
        columns={columns}
        getKey={(row) => row.id}
      />
    </>
  );
}
