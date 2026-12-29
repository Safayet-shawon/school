'use client';

import { Pencil, ShoppingBag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { StockItemDetail, StockLot, StockPlace } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { BackLink, Figure, Figures } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { ListPagination } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LowBadge, StatusBadge } from './badges';
import { ItemForm } from './item-form';
import { SourceLink, useSigned } from './movements-page';
import { LoadingCard, Timeline } from './parts';
import { useMovements, useStockItem } from './queries';

export function ItemPage({ itemId }: { itemId: string }) {
  const t = useTranslations('Inventory.items');
  const query = useStockItem(itemId);
  return (
    <>
      <BackLink href="/inventory/items">{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(data) => <Item data={data} />}
      </QueryView>
    </>
  );
}

function Item({ data }: { data: StockItemDetail }) {
  const { item, places, lots, lastCostMinor } = data;
  const t = useTranslations('Inventory.items');
  const kinds = useTranslations('Inventory.itemKind');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const can = useCan();
  const [editing, setEditing] = useState(false);
  const placeColumns: Column<StockPlace>[] = [
    {
      key: 'place',
      header: t('store'),
      role: 'lead',
      cell: (row) => <span className="font-semibold">{localized(row.location.name)}</span>,
    },
    {
      key: 'available',
      header: t('available'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{format.number(row.available)}</span>,
    },
    {
      key: 'reserved',
      header: t('reserved'),
      align: 'end',
      cell: (row) => format.number(row.reserved),
    },
    {
      key: 'notValued',
      header: t('notValued'),
      align: 'end',
      cell: (row) => format.number(row.notValued),
    },
    { key: 'onHand', header: t('onHand'), align: 'end', cell: (row) => format.number(row.onHand) },
    { key: 'value', header: t('value'), align: 'end', cell: (row) => money(row.valueMinor) },
  ];
  const lotColumns: Column<StockLot>[] = [
    {
      key: 'received',
      header: t('receivedOn'),
      role: 'lead',
      cell: (row) => <span className="font-semibold">{dates.date(row.receivedOn)}</span>,
    },
    { key: 'place', header: t('store'), cell: (row) => localized(row.location.name) },
    {
      key: 'quantity',
      header: t('quantity'),
      align: 'end',
      cell: (row) => format.number(row.quantity),
    },
    {
      key: 'value',
      header: t('value'),
      align: 'end',
      cell: (row) => (row.valueMinor === null ? t('costOpen') : money(row.valueMinor)),
    },
  ];
  return (
    <>
      <PageHeader
        title={localized(item.name)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {item.sku} · {localized(item.category.name)} · {localized(item.unit.name)}
            {item.low ? <LowBadge /> : null}
            {item.status === 'archived' ? <StatusBadge status={item.status} /> : null}
          </span>
        }
        action={
          <>
            {can('inventory.manage') ? (
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil aria-hidden />
                {t('edit')}
              </Button>
            ) : null}
            {can('procurement.request') && item.status === 'active' ? (
              <Button asChild>
                <Link href={`/inventory/requisitions/new?itemId=${item.id}`}>
                  <ShoppingBag aria-hidden />
                  {t('order')}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <Figures>
        <Figure
          label={t('available')}
          value={format.number(item.available)}
          tone={item.low ? 'danger' : undefined}
          hint={t('reorderAt', { level: format.number(item.reorderLevel) })}
        />
        <Figure
          label={t('onHand')}
          value={format.number(item.onHand)}
          hint={t('onHandHint', {
            reserved: format.number(item.reserved),
            notValued: format.number(item.notValued),
          })}
        />
        <Figure label={t('onOrder')} value={format.number(item.onOrder)} />
        <Figure
          label={t('value')}
          value={money(item.valueMinor)}
          hint={
            lastCostMinor === null ? undefined : t('lastCost', { amount: money(lastCostMinor) })
          }
        />
      </Figures>
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid gap-4">
          <Card>
            <CardHeader title={t('byStore')} description={t('byStoreBody')} />
            {places.length > 0 ? (
              <DataTable
                caption={t('byStore')}
                columns={placeColumns}
                rows={places}
                getKey={(row) => row.location.id}
              />
            ) : (
              <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('nowhere')}</p>
            )}
          </Card>
          {lots.length > 0 ? (
            <Card>
              <CardHeader title={t('lots')} description={t('lotsBody')} />
              <DataTable
                caption={t('lots')}
                columns={lotColumns}
                rows={lots}
                getKey={(row) => row.id}
              />
            </Card>
          ) : null}
          <Card className="px-4 py-2 md:px-6">
            <Facts
              items={[
                [t('kind'), kinds(item.kind)],
                [t('barcode'), item.barcode ?? '—'],
                [t('price'), item.priceMinor === null ? '—' : money(item.priceMinor)],
                [t('reorderQuantity'), format.number(item.reorderQuantity)],
              ]}
            />
          </Card>
        </div>
        <ItemHistory itemId={item.id} />
      </div>
      {editing ? <ItemForm item={item} open onOpenChange={setEditing} /> : null}
    </>
  );
}

/** Everything that ever happened to this item, the newest first. */
function ItemHistory({ itemId }: { itemId: string }) {
  const t = useTranslations('Inventory.movements');
  const kinds = useTranslations('Inventory.movement');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const signed = useSigned();
  const [page, setPage] = useState(1);
  const query = useMovements({ itemId, page, pageSize: 10 });
  return (
    <Card>
      <CardHeader title={t('ofItem')} description={t('ofItemBody')} />
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) => (
          <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
            {data.items.length === 0 ? (
              <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noneBody')}</p>
            ) : (
              <Timeline
                label={t('ofItem')}
                moments={data.items.map((row) => ({
                  key: row.id,
                  title: (
                    <>
                      {kinds(row.kind)}
                      {row.quantity === 0 ? null : (
                        <span className="tabular-nums"> {signed(row.quantity)}</span>
                      )}
                    </>
                  ),
                  at: row.at,
                  detail: (
                    <>
                      {localized(row.location.name)} ·{' '}
                      {t('leaves', { count: format.number(row.balance) })}
                      <span className="block">
                        <SourceLink source={row.source} /> · {localized(row.by)}
                      </span>
                      {row.note ? <span className="block">{row.note}</span> : null}
                    </>
                  ),
                  tone: row.quantity > 0 ? 'success' : row.quantity < 0 ? 'danger' : undefined,
                }))}
              />
            )}
            <ListPagination pageInfo={data.pageInfo} onPageChange={setPage} />
          </div>
        )}
      </QueryView>
    </Card>
  );
}
