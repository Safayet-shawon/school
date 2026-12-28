'use client';

import { ChevronRight, ClipboardList, PackageCheck, ScanBarcode, ShoppingBag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { InventoryOverview } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { Figure, Figures } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { ItemName, LoadingCard, refOf } from './parts';
import { useStockOverview } from './queries';

/** What needs somebody today: goods that run out, goods on their way, papers that wait. */
export function InventoryHome() {
  const t = useTranslations('Inventory.home');
  const can = useCan();
  const query = useStockOverview();
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <>
            {can('procurement.request') ? (
              <Button asChild size="lg" variant="secondary" className="max-sm:w-full">
                <Link href="/inventory/requisitions/new">
                  <ShoppingBag aria-hidden />
                  {t('request')}
                </Link>
              </Button>
            ) : null}
            {can('store.sell') ? (
              <Button asChild size="lg" className="max-sm:w-full">
                <Link href="/inventory/sell">
                  <ScanBarcode aria-hidden />
                  {t('sell')}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <QueryView query={query} loading={<LoadingCard rows={8} />}>
        {(data) => <Overview data={data} />}
      </QueryView>
    </>
  );
}

function Overview({ data }: { data: InventoryOverview }) {
  const t = useTranslations('Inventory.home');
  const items = useTranslations('Inventory.items');
  const format = useFormat();
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const can = useCan();
  const all = new URLSearchParams(data.low.map(({ id }) => ['itemId', id]));
  return (
    <div className="grid gap-4">
      <Figures>
        <Figure
          label={t('value')}
          value={money(data.valueMinor)}
          hint={t('notValued', { count: data.notValued })}
          href="/inventory/reports"
        />
        <Figure
          label={t('low')}
          value={format.number(data.lowCount)}
          tone={data.lowCount > 0 ? 'danger' : undefined}
          hint={t('lowHint')}
          href="/inventory/items?level=low"
        />
        <Figure
          label={t('toMatch')}
          value={format.number(data.toMatch)}
          hint={t('toPay', { amount: money(data.toPayMinor) })}
          href={can('procurement.view') ? '/inventory/invoices?status=waiting' : undefined}
        />
        <Figure
          label={t('sales')}
          value={money(data.sales.totalMinor)}
          hint={t('salesHint', { count: data.sales.count, pending: data.sales.pending })}
          href={can('store.sell') ? '/inventory/sales' : undefined}
        />
      </Figures>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader
            title={t('runningLow')}
            description={t('runningLowBody')}
            action={
              data.low.length > 1 && can('procurement.request') ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/inventory/requisitions/new?${all}`}>
                    <ClipboardList aria-hidden />
                    {t('orderAll')}
                  </Link>
                </Button>
              ) : null
            }
          />
          {data.low.length === 0 ? (
            <StateMessage icon={PackageCheck} title={t('nothingLow')} />
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {data.low.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 md:px-6"
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <ItemName item={refOf(item)} link />
                    <p className="text-label">
                      {items('left', {
                        count: format.number(item.available),
                        level: format.number(item.reorderLevel),
                      })}
                      {item.onOrder > 0
                        ? ` · ${items('coming', { count: format.number(item.onOrder) })}`
                        : ''}
                    </p>
                  </div>
                  {item.onOrder > 0 ? (
                    <Badge tone="info">{t('ordered')}</Badge>
                  ) : can('procurement.request') ? (
                    <Button asChild size="sm">
                      <Link href={`/inventory/requisitions/new?itemId=${item.id}`}>
                        {t('order')}
                        <span className="sr-only">: {localized(item.name)}</span>
                      </Link>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="grid gap-4">
          <Card>
            <CardHeader title={t('coming')} />
            {data.toReceive.length === 0 ? (
              <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('nothingComing')}</p>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {data.toReceive.map((row) => (
                  <li key={row.order.id}>
                    <Link
                      href={`/inventory/orders/${row.order.id}`}
                      className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-canvas md:px-6"
                    >
                      <span className="min-w-0">
                        <span className="block font-semibold">{localized(row.supplier.name)}</span>
                        <span className="block text-label text-ink-secondary">
                          {row.order.number} ·{' '}
                          {t('expected', {
                            date: dates.date(row.expectedOn),
                            count: format.number(row.outstanding),
                          })}
                        </span>
                      </span>
                      {row.late ? <Badge tone="danger">{t('late')}</Badge> : null}
                      <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={t('waiting')} />
            <ul className="divide-y divide-line border-t border-line">
              <Waiting
                label={t('openRequisitions')}
                count={data.openRequisitions}
                href="/inventory/requisitions"
              />
              <Waiting
                label={t('adjustments')}
                count={data.waiting}
                href="/inventory/adjustments?status=requested"
              />
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Waiting({ label, count, href }: { label: string; count: number; href: string }) {
  const format = useFormat();
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 transition-colors hover:bg-canvas md:px-6"
      >
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{format.number(count)}</span>
      </Link>
    </li>
  );
}
