'use client';

import { PackageCheck, ReceiptText, Send, Truck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { procurementService as service } from '@/api/services/inventory';
import type { PurchaseOrder, PurchaseOrderLine } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { BackLink } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { DeliveryList } from './deliveries-page';
import { CancelForm, InvoiceForm, ReceiveForm } from './order-forms';
import { OrderPaper } from './order-paper';
import { Decision, ItemName, LoadingCard, PaperHistory, PaperLink, Step, Trail } from './parts';
import { useBack } from './paths';
import { useInventoryKeys, useOrder } from './queries';

export function OrderPage({ orderId }: { orderId: string }) {
  const t = useTranslations('Inventory.orders');
  const back = useBack('orders');
  const query = useOrder(orderId);
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(row) => <Order row={row} />}
      </QueryView>
    </>
  );
}

function Order({ row }: { row: PurchaseOrder }) {
  const t = useTranslations('Inventory.orders');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const keys = useInventoryKeys();
  const [open, setOpen] = useState<'receive' | 'invoice' | 'cancel' | null>(null);
  const record = keys.one('orders', row.id);
  const can = (step: PurchaseOrder['steps'][number]) => row.steps.includes(step);
  const number = (key: keyof PurchaseOrderLine, header: string): Column<PurchaseOrderLine> => ({
    key,
    header,
    align: 'end',
    cell: (line) => format.number(line[key] as number),
  });
  const columns: Column<PurchaseOrderLine>[] = [
    {
      key: 'item',
      header: t('item'),
      role: 'lead',
      cell: (line) => <ItemName item={line.item} link />,
    },
    number('ordered', t('ordered')),
    number('accepted', t('accepted')),
    {
      key: 'refused',
      header: t('refused'),
      align: 'end',
      cell: (line) =>
        line.rejected + line.damaged === 0
          ? format.number(0)
          : t('refusedSplit', {
              rejected: format.number(line.rejected),
              damaged: format.number(line.damaged),
            }),
    },
    {
      key: 'outstanding',
      header: t('outstanding'),
      align: 'end',
      cell: (line) => (
        <span>
          <span className="font-semibold">{format.number(line.outstanding)}</span>
          {line.cancelled > 0 ? (
            <span className="block text-caption text-ink-secondary">
              {t('cancelledCount', { count: format.number(line.cancelled) })}
            </span>
          ) : null}
        </span>
      ),
    },
    number('invoiced', t('invoiced')),
    {
      key: 'price',
      header: t('unitPrice'),
      align: 'end',
      cell: (line) => money(line.unitPriceMinor),
    },
    {
      key: 'total',
      header: t('total'),
      align: 'end',
      cell: (line) => <span className="font-semibold">{money(line.totalMinor)}</span>,
    },
  ];
  const toInvoice = row.lines.some((line) => line.toInvoice > 0);
  const stage =
    row.invoices.length > 0
      ? 'invoice'
      : row.deliveries.length > 0 || row.status === 'sent'
        ? 'goods'
        : 'order';
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={t('oneTitle', { number: row.number })}
          description={
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge status={row.status} />
              {row.late ? <Badge tone="danger">{t('late')}</Badge> : null}
              {localized(row.supplier.name)}
            </span>
          }
          action={
            <>
              <PrintButton />
              {can('submit') ? (
                <Step
                  label={t('submit')}
                  icon={<Send aria-hidden />}
                  title={t('submitTitle')}
                  description={t('submitBody')}
                  facts={[row.id, row.version, 'submit']}
                  send={(_, submissionKey) =>
                    service.submitOrder(row.id, { version: row.version, submissionKey })
                  }
                  record={record}
                  done={t('submitted')}
                />
              ) : null}
              {can('send') ? (
                <Step
                  label={t('send')}
                  icon={<Truck aria-hidden />}
                  title={t('sendTitle', { name: localized(row.supplier.name) })}
                  description={t('sendBody')}
                  facts={[row.id, row.version, 'send']}
                  send={(_, submissionKey) =>
                    service.sendOrder(row.id, { version: row.version, submissionKey })
                  }
                  record={record}
                  done={t('sent')}
                />
              ) : null}
              {can('invoice') ? (
                <Button
                  variant={toInvoice ? 'primary' : 'secondary'}
                  onClick={() => setOpen('invoice')}
                >
                  <ReceiptText aria-hidden />
                  {t('invoice')}
                </Button>
              ) : null}
              {can('receive') ? (
                <Button
                  variant={can('send') ? 'secondary' : 'primary'}
                  onClick={() => setOpen('receive')}
                >
                  <PackageCheck aria-hidden />
                  {t('receive')}
                </Button>
              ) : null}
            </>
          }
        />
        <Trail now={stage} />
        <div className="grid items-start gap-4">
          <Card>
            <CardHeader title={t('goods')} description={t('goodsBody')} />
            <DataTable
              caption={t('goods')}
              columns={columns}
              rows={row.lines}
              getKey={(line) => line.id}
            />
          </Card>
          <div className="flex flex-wrap gap-2 empty:hidden">
            <Decision
              row={row}
              waits={row.status === 'submitted'}
              open={can('decide')}
              body={t('approveBody', { amount: money(row.totalMinor) })}
              send={(body) => service.decideOrder(row.id, body)}
              record={record}
            />
            {can('cancel') ? (
              <Button variant="ghost" onClick={() => setOpen('cancel')}>
                {t('cancel')}
              </Button>
            ) : null}
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card className="px-4 py-2 md:px-6">
              <Facts
                items={[
                  [t('total'), money(row.totalMinor)],
                  [
                    t('supplier'),
                    <PaperLink key="s" place="suppliers" paper={row.supplier}>
                      {localized(row.supplier.name)}
                    </PaperLink>,
                  ],
                  [t('deliverTo'), localized(row.location.name)],
                  [t('expectedOn'), dates.date(row.expectedOn)],
                  [
                    t('request'),
                    <PaperLink key="r" place="requisitions" paper={row.requisition} />,
                  ],
                  [
                    t('quotations'),
                    <PaperLink key="q" place="quotations" paper={row.quotationRequest} />,
                  ],
                  [
                    t('invoices'),
                    row.invoices.length === 0 ? (
                      '—'
                    ) : (
                      <span key="i" className="flex flex-wrap justify-end gap-x-3">
                        {row.invoices.map((paper) => (
                          <PaperLink key={paper.id} place="invoices" paper={paper} />
                        ))}
                      </span>
                    ),
                  ],
                  ...(row.note ? [[t('note'), row.note] as const] : []),
                ]}
              />
            </Card>
            <Card>
              <CardHeader title={t('history')} />
              <PaperHistory history={row.history} />
            </Card>
          </div>
          {row.deliveries.length > 0 ? (
            <section>
              <h2 className="mb-3 text-heading font-semibold">{t('deliveries')}</h2>
              <DeliveryList orderId={row.id} />
            </section>
          ) : null}
        </div>
      </div>
      <OrderPaper row={row} />
      {open === 'receive' ? <ReceiveForm row={row} onClose={() => setOpen(null)} /> : null}
      {open === 'invoice' ? <InvoiceForm row={row} onClose={() => setOpen(null)} /> : null}
      {open === 'cancel' ? <CancelForm row={row} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
