'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { SpendingRow, StockLoss, StockReportRow, StoreReportDay } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { Field } from '@/design-system/components/field';
import { DateInput } from '@/design-system/components/input';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCan, useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { Figure, Figures } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { QueryView } from '@/shared/shell/query-view';
import { AgreesBadge } from './badges';
import { ItemName, LoadingCard, PaperLink } from './parts';
import { useSpendingReport, useStockReport, useStoreReport } from './queries';

/** Stock, purchases and the shop, each next to what the ledger says about the same thing. */
export function ReportsPage() {
  const t = useTranslations('Inventory.reports');
  const can = useCan();
  const finance = can('finance.view');
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={t('title')} description={t('about')} />
      </div>
      <PageTabs
        label={t('title')}
        tabs={[
          ...(finance || can('inventory.view')
            ? [{ value: 'stock', label: t('stock'), content: <StockValue /> }]
            : []),
          ...(finance || can('procurement.view')
            ? [{ value: 'purchases', label: t('purchases'), content: <Purchases /> }]
            : []),
          ...(finance || can('store.report')
            ? [{ value: 'shop', label: t('shop'), content: <Shop /> }]
            : []),
        ]}
      />
    </>
  );
}

/** The controls stay on the screen, the name of the school goes on the paper. */
function Sheet({
  title,
  period,
  controls,
  children,
}: {
  title: string;
  period?: string;
  controls?: ReactNode;
  children: ReactNode;
}) {
  const localized = useLocalized();
  const { institution } = useWorkspace();
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        {controls}
        <PrintButton />
      </div>
      <div>
        <p className="hidden font-semibold text-signature print:block">
          {localized(institution.name)}
        </p>
        <h2 className="text-heading font-semibold">{title}</h2>
        {period ? <p className="text-ink-secondary">{period}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** What the store counted and what the ledger holds. They have to be the same. */
function Agreement({
  agrees,
  rows,
}: {
  agrees: boolean;
  rows: readonly (readonly [string, number])[];
}) {
  const t = useTranslations('Inventory.reports');
  const money = useMoney();
  return (
    <Card className="flex flex-wrap items-center gap-x-8 gap-y-2 px-4 py-4 md:px-6">
      <AgreesBadge agrees={agrees} />
      <dl className="flex flex-wrap gap-x-8 gap-y-1">
        {rows.map(([label, amount]) => (
          <div key={label} className="flex gap-2">
            <dt className="text-ink-secondary">{label}</dt>
            <dd className="font-semibold tabular-nums">{money(amount)}</dd>
          </div>
        ))}
      </dl>
      <p className="w-full text-label text-ink-secondary">
        {t(agrees ? 'agreesBody' : 'differsBody')}
      </p>
    </Card>
  );
}

function Table<Row>({
  title,
  columns,
  rows,
  getKey,
}: {
  title: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  getKey: (row: Row) => string;
}) {
  const t = useTranslations('Inventory.reports');
  return (
    <Card>
      <h3 className="px-4 pt-4 pb-2 font-semibold md:px-6">{title}</h3>
      {rows.length > 0 ? (
        <DataTable caption={title} columns={columns} rows={rows} getKey={getKey} />
      ) : (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('nothing')}</p>
      )}
    </Card>
  );
}

/** A span of days. An empty answer keeps the choice of the API: the running month. */
function useSpan() {
  const t = useTranslations('Finance.common');
  const [span, setSpan] = useState<{ from?: string; to?: string }>({});
  const fields = (data: { from: string; to: string }) =>
    (['from', 'to'] as const).map((key) => (
      <Field key={key} label={t(key)} className="max-sm:flex-1">
        <DateInput
          value={span[key] ?? data[key]}
          min={key === 'to' ? data.from : undefined}
          onChange={(event) => {
            const value = event.target.value;
            if (!value) return;
            const next = { from: data.from, to: data.to, ...span, [key]: value };
            // Moving one end past the other makes it one day instead of an impossible span.
            setSpan(next.from > next.to ? { from: value, to: value } : next);
          }}
        />
      </Field>
    ));
  return { span, fields };
}

function StockValue() {
  const t = useTranslations('Inventory.reports');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const query = useStockReport();
  const columns = (of: string): Column<StockReportRow>[] => [
    {
      key: 'of',
      header: of,
      role: 'lead',
      cell: (row) => <span className="font-semibold">{localized(row.of.name)}</span>,
    },
    { key: 'items', header: t('items'), align: 'end', cell: (row) => format.number(row.items) },
    { key: 'onHand', header: t('onHand'), align: 'end', cell: (row) => format.number(row.onHand) },
    {
      key: 'notValued',
      header: t('notValued'),
      align: 'end',
      cell: (row) => format.number(row.notValued),
    },
    {
      key: 'value',
      header: t('value'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.valueMinor)}</span>,
    },
  ];
  const losses: Column<StockLoss>[] = [
    { key: 'item', header: t('item'), role: 'lead', cell: (row) => <ItemName item={row.item} /> },
    { key: 'what', header: t('what'), cell: (row) => t(`loss.${row.what}`) },
    {
      key: 'quantity',
      header: t('quantity'),
      align: 'end',
      cell: (row) => format.number(row.quantity),
    },
    {
      key: 'why',
      header: t('why'),
      cell: (row) => (
        <div>
          <span className="block wrap-anywhere">{row.reason}</span>
          <span className="block text-label text-ink-secondary">
            {row.number} · {dates.date(row.on)}
          </span>
        </div>
      ),
    },
  ];
  return (
    <QueryView query={query} loading={<LoadingCard />}>
      {(data) => (
        <Sheet title={t('stockTitle')} period={t('fifo')}>
          <Agreement
            agrees={data.agrees}
            rows={[
              [t('counted'), data.valueMinor],
              [t('ledger'), data.ledgerMinor],
            ]}
          />
          {data.notValued > 0 ? (
            <p className="text-label">{t('notValuedNote', { count: data.notValued })}</p>
          ) : null}
          <Table
            title={t('byCategory')}
            columns={columns(t('category'))}
            rows={data.categories}
            getKey={(row) => row.of.id}
          />
          <Table
            title={t('byStore')}
            columns={columns(t('store'))}
            rows={data.places}
            getKey={(row) => row.of.id}
          />
          <Table title={t('losses')} columns={losses} rows={data.losses} getKey={(row) => row.id} />
        </Sheet>
      )}
    </QueryView>
  );
}

function Purchases() {
  const t = useTranslations('Inventory.reports');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const { span, fields } = useSpan();
  const query = useSpendingReport(span);
  const amount = (
    key: 'orderedMinor' | 'approvedMinor' | 'paidMinor' | 'dueMinor',
    label: string,
  ) =>
    ({
      key,
      header: label,
      align: 'end',
      cell: (row: SpendingRow) => money(row[key]),
    }) satisfies Column<SpendingRow>;
  return (
    <QueryView query={query} loading={<LoadingCard />}>
      {(data) => (
        <Sheet
          title={t('purchasesTitle')}
          period={`${dates.date(data.from)} – ${dates.date(data.to)}`}
          controls={fields(data)}
        >
          <Figures>
            <Figure label={t('ordered')} value={money(data.orderedMinor)} />
            <Figure label={t('approved')} value={money(data.approvedMinor)} />
            <Figure label={t('paid')} value={money(data.paidMinor)} />
            <Figure label={t('due')} value={money(data.dueMinor)} hint={t('dueHint')} />
          </Figures>
          <Agreement
            agrees={data.agrees}
            rows={[
              [t('owed'), data.dueMinor],
              [t('ledger'), data.ledgerMinor],
            ]}
          />
          <Table
            title={t('bySupplier')}
            columns={[
              {
                key: 'of',
                header: t('supplier'),
                role: 'lead',
                cell: (row) => (
                  <PaperLink place="suppliers" paper={row.of}>
                    {localized(row.of.name)}
                  </PaperLink>
                ),
              },
              amount('orderedMinor', t('ordered')),
              amount('approvedMinor', t('approved')),
              amount('paidMinor', t('paid')),
              amount('dueMinor', t('due')),
            ]}
            rows={data.suppliers}
            getKey={(row) => row.of.id}
          />
          <Table
            title={t('byCategory')}
            columns={[
              {
                key: 'of',
                header: t('category'),
                role: 'lead',
                cell: (row) => <span className="font-semibold">{localized(row.of.name)}</span>,
              },
              {
                key: 'approved',
                header: t('approved'),
                align: 'end',
                cell: (row) => money(row.approvedMinor),
              },
            ]}
            rows={data.categories}
            getKey={(row) => row.of.id}
          />
        </Sheet>
      )}
    </QueryView>
  );
}

function Shop() {
  const t = useTranslations('Inventory.reports');
  const ways = useTranslations('Finance.method');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const { span, fields } = useSpan();
  const query = useStoreReport(span);
  const days: Column<StoreReportDay>[] = [
    {
      key: 'on',
      header: t('day'),
      role: 'lead',
      cell: (row) => <span className="font-semibold">{dates.date(row.on)}</span>,
    },
    {
      key: 'count',
      header: t('salesCount'),
      align: 'end',
      cell: (row) => format.number(row.count),
    },
    { key: 'revenue', header: t('revenue'), align: 'end', cell: (row) => money(row.revenueMinor) },
    { key: 'cost', header: t('goodsCost'), align: 'end', cell: (row) => money(row.costMinor) },
    {
      key: 'profit',
      header: t('profit'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.profitMinor)}</span>,
    },
  ];
  return (
    <QueryView query={query} loading={<LoadingCard />}>
      {(data) => (
        <Sheet
          title={t('shopTitle')}
          period={`${dates.date(data.from)} – ${dates.date(data.to)}`}
          controls={fields(data)}
        >
          <Figures>
            <Figure
              label={t('revenue')}
              value={money(data.revenueMinor)}
              hint={t('revenueHint', {
                gross: money(data.grossMinor),
                discount: money(data.discountMinor),
                refund: money(data.refundMinor),
              })}
            />
            <Figure label={t('goodsCost')} value={money(data.costMinor)} />
            <Figure
              label={t('profit')}
              value={money(data.profitMinor)}
              tone={data.profitMinor < 0 ? 'danger' : 'success'}
            />
            <Figure label={t('salesCount')} value={format.number(data.count)} />
          </Figures>
          <Agreement
            agrees={data.agrees}
            rows={[
              [t('ledgerRevenue'), data.ledgerRevenueMinor],
              [t('ledgerCost'), data.ledgerCostMinor],
            ]}
          />
          <Table title={t('byDay')} columns={days} rows={data.days} getKey={(row) => row.on} />
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Table
              title={t('byCashier')}
              columns={[
                {
                  key: 'name',
                  header: t('cashier'),
                  role: 'lead',
                  cell: (row) => <span className="font-semibold">{localized(row.name)}</span>,
                },
                {
                  key: 'count',
                  header: t('salesCount'),
                  align: 'end',
                  cell: (row) => format.number(row.count),
                },
                {
                  key: 'total',
                  header: t('sold'),
                  align: 'end',
                  cell: (row) => money(row.totalMinor),
                },
              ]}
              rows={data.cashiers}
              getKey={(row) => row.name.en}
            />
            <Table
              title={t('byMethod')}
              columns={[
                {
                  key: 'method',
                  header: t('method'),
                  role: 'lead',
                  cell: (row) => <span className="font-semibold">{ways(row.method)}</span>,
                },
                {
                  key: 'total',
                  header: t('sold'),
                  align: 'end',
                  cell: (row) => money(row.totalMinor),
                },
              ]}
              rows={data.methods}
              getKey={(row) => row.method}
            />
          </div>
          <Table
            title={t('byItem')}
            columns={[
              {
                key: 'item',
                header: t('item'),
                role: 'lead',
                cell: (row) => <ItemName item={row.item} />,
              },
              {
                key: 'quantity',
                header: t('quantity'),
                align: 'end',
                cell: (row) => format.number(row.quantity),
              },
              {
                key: 'revenue',
                header: t('revenue'),
                align: 'end',
                cell: (row) => money(row.revenueMinor),
              },
            ]}
            rows={data.items}
            getKey={(row) => row.item.id}
          />
        </Sheet>
      )}
    </QueryView>
  );
}
