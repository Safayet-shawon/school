'use client';

import { Ban, Undo2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { storeService as service } from '@/api/services/inventory';
import type { ReturnCondition, Sale, SaleLine } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { NumberField, RadioField, TextAreaField } from '@/shared/forms/fields';
import { text, whole } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { most } from './line-fields';
import { AskedAndDecided, Decision, ItemName, LoadingCard, sendLines, Step } from './parts';
import { useBack } from './paths';
import { useSale } from './queries';
import { PendingPayment, SaleReceipt } from './sale-parts';

export function SalePage({ saleId }: { saleId: string }) {
  const t = useTranslations('Inventory.sales');
  const back = useBack('sales');
  const query = useSale(saleId);
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(sale) => <Record sale={sale} />}
      </QueryView>
    </>
  );
}

function Record({ sale }: { sale: Sale }) {
  const t = useTranslations('Inventory.sales');
  const one = useTranslations('Inventory.sale');
  const conditions = useTranslations('Inventory.condition');
  const ways = useTranslations('Finance.method');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const money = useMoney();
  const [returning, setReturning] = useState(false);
  const costs = sale.lines.some((line) => line.costMinor !== null);
  const columns: Column<SaleLine>[] = [
    {
      key: 'item',
      header: t('item'),
      role: 'lead',
      cell: (line) => <ItemName item={line.item} link />,
    },
    {
      key: 'quantity',
      header: t('quantity'),
      align: 'end',
      cell: (line) => format.number(line.quantity),
    },
    { key: 'price', header: t('price'), align: 'end', cell: (line) => money(line.unitPriceMinor) },
    {
      key: 'discount',
      header: t('discount'),
      align: 'end',
      cell: (line) => money(line.discountMinor),
    },
    {
      key: 'total',
      header: t('total'),
      align: 'end',
      cell: (line) => <span className="font-semibold">{money(line.totalMinor)}</span>,
    },
  ];
  if (costs) {
    columns.push({
      key: 'cost',
      header: t('cost'),
      align: 'end',
      cell: (line) => (line.costMinor === null ? '—' : money(line.costMinor)),
    });
  }
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('oneTitle', { number: sale.number })}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge status={sale.status} /> {moment(sale.at)}
            </span>
          }
          action={
            <>
              {sale.receiptNumber ? <PrintButton /> : null}
              {sale.steps.includes('void') ? (
                <Step
                  label={t('void')}
                  icon={<Ban aria-hidden />}
                  variant="secondary"
                  tone="danger"
                  title={t('voidTitle', { number: sale.number })}
                  description={t('voidBody')}
                  reason="required"
                  facts={[sale.id, sale.version, 'void']}
                  send={(reason, submissionKey) =>
                    service.takeBack(sale.id, { kind: 'void', reason, lines: [], submissionKey })
                  }
                  done={t('asked')}
                />
              ) : null}
              {sale.steps.includes('return') ? (
                <Button onClick={() => setReturning(true)}>
                  <Undo2 aria-hidden />
                  {t('takeBack')}
                </Button>
              ) : null}
            </>
          }
        />
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-4 print:hidden">
          {sale.status === 'pending' ? <PendingPayment sale={sale} /> : null}
          <Card>
            <CardHeader title={t('goods')} />
            <DataTable
              caption={t('goods')}
              columns={columns}
              rows={sale.lines}
              getKey={(line) => line.id}
            />
          </Card>
          {sale.returns.length > 0 ? (
            <Card>
              <CardHeader title={t('returns')} />
              <ul className="divide-y divide-line border-t border-line">
                {sale.returns.map((row) => (
                  <li key={row.id} className="grid gap-2 px-4 py-4 md:px-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">
                        {row.number} · {t(`returnKind.${row.kind}`)}
                      </span>
                      <StatusBadge status={row.status} />
                      <span className="ml-auto font-semibold tabular-nums">
                        {money(row.amountMinor)}
                      </span>
                    </div>
                    <p className="wrap-anywhere">{row.reason}</p>
                    <ul className="text-label">
                      {row.lines.map((line) => (
                        <li key={line.saleLineId}>
                          {format.number(line.quantity)} × {localized(line.item.name)} ·{' '}
                          {conditions(line.condition)}
                        </li>
                      ))}
                    </ul>
                    <AskedAndDecided row={row} />
                    <div className="flex flex-wrap gap-2 empty:hidden">
                      <Decision
                        row={row}
                        waits={row.status === 'requested'}
                        open={row.mayDecide}
                        body={t('approveBody', {
                          amount: money(row.amountMinor),
                          method: ways(row.method),
                        })}
                        send={(body) => service.decideReturn(row.id, body)}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          <Card className="px-4 py-2 md:px-6">
            <Facts
              items={[
                [
                  t('customer'),
                  sale.student
                    ? `${localized(sale.student.name)}, ${sale.student.institutionalId}`
                    : sale.customerName || t('walkIn'),
                ],
                [t('cashier'), localized(sale.cashier)],
                [t('shop'), localized(sale.location.name)],
                [t('method'), ways(sale.method)],
                [t('total'), money(sale.totalMinor)],
                ...(sale.discountMinor > 0
                  ? [
                      [
                        t('discount'),
                        `${money(sale.discountMinor)}, ${sale.discountReason}`,
                      ] as const,
                    ]
                  : []),
                ...(sale.refundedMinor > 0
                  ? [[t('refundedLabel'), money(sale.refundedMinor)] as const]
                  : []),
                ...(sale.journals.length > 0
                  ? [[t('journals'), sale.journals.map(({ number }) => number).join(', ')] as const]
                  : []),
              ]}
            />
          </Card>
        </div>
        {sale.receiptNumber ? (
          <SaleReceipt sale={sale} />
        ) : (
          <p className="text-ink-secondary">{one('noReceipt')}</p>
        )}
      </div>
      {returning ? <ReturnForm sale={sale} onClose={() => setReturning(false)} /> : null}
    </>
  );
}

interface Values {
  reason: string;
  lines: { id: string; quantity: number; condition: ReturnCondition }[];
}
const schema = z.object({
  reason: text(500),
  lines: z.array(
    z.object({
      id: z.string(),
      quantity: whole(0, most),
      condition: z.enum(['good', 'damaged']),
    }),
  ),
});

/** Everything about a return starts from the sale it belongs to. */
function ReturnForm({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const t = useTranslations('Inventory.sales');
  const lines = useTranslations('Inventory.lines');
  const conditions = useTranslations('Inventory.condition');
  const hints = useTranslations('Inventory.conditionHint');
  const format = useFormat();
  const keyFor = useSubmissionKey();
  const open = sale.lines.filter((line) => line.returnable > 0);
  const save = useChange((values: Values) => {
    const places = values.lines.flatMap(({ quantity }, index) => (quantity > 0 ? [index] : []));
    const facts = {
      kind: 'return' as const,
      reason: values.reason,
      lines: places.map((index) => {
        const { id, quantity, condition } = values.lines[index]!;
        return { saleLineId: id, quantity, condition };
      }),
    };
    return sendLines(places, () =>
      service.takeBack(sale.id, { ...facts, submissionKey: keyFor(facts) }),
    );
  });
  return (
    <FormDrawer<Values>
      open
      onOpenChange={onClose}
      title={t('takeBack')}
      description={t('takeBackBody')}
      submitLabel={t('takeBackAsk')}
      schema={schema}
      values={{
        reason: '',
        lines: open.map((line) => ({ id: line.id, quantity: 0, condition: 'good' })),
      }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('asked'));
      }}
    >
      <ul className="grid gap-3">
        {open.map((line, index) => (
          <li key={line.id} className="grid gap-3 rounded-control border border-line p-3">
            <div>
              <ItemName item={line.item} />
              <p className="text-label">
                {t('returnable', { count: format.number(line.returnable) })}
              </p>
            </div>
            <NumberField name={`lines.${index}.quantity`} label={lines('quantity')} min={0} />
            <RadioField
              name={`lines.${index}.condition`}
              label={t('condition')}
              required
              columns="sm:grid-cols-2"
              options={(['good', 'damaged'] as const).map((value) => ({
                value,
                label: conditions(value),
                hint: hints(value),
              }))}
            />
          </li>
        ))}
      </ul>
      <TextAreaField name="reason" label={t('reason')} required most={500} />
    </FormDrawer>
  );
}
