'use client';

import { LockKeyhole, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { SupplierDetail, SupplierOrderLine, SupplierTransaction } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { BackLink, Figure, Figures } from '@/shared/finance/parts';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { StatusBadge } from './badges';
import { LoadingCard, PaperLink } from './parts';
import { useBack } from './paths';
import { useSupplier } from './queries';
import { PaymentInfoForm, SupplierForm } from './supplier-forms';

export function SupplierPage({ supplierId }: { supplierId: string }) {
  const t = useTranslations('Inventory.suppliers');
  const back = useBack('suppliers');
  const query = useSupplier(supplierId);
  return (
    <>
      <BackLink href={back}>{t('back')}</BackLink>
      <QueryView page query={query} loading={<LoadingCard />}>
        {(data) => <Profile data={data} />}
      </QueryView>
    </>
  );
}

function Profile({ data: { supplier, orders, transactions, totals } }: { data: SupplierDetail }) {
  const t = useTranslations('Inventory.suppliers');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const can = useCan();
  const [open, setOpen] = useState<'profile' | 'payment' | null>(null);
  const orderColumns: Column<SupplierOrderLine>[] = [
    {
      key: 'number',
      header: t('order'),
      role: 'lead',
      cell: (row) => <PaperLink place="orders" paper={row} />,
    },
    { key: 'on', header: t('date'), cell: (row) => dates.date(row.on) },
    { key: 'total', header: t('amount'), align: 'end', cell: (row) => money(row.totalMinor) },
    { key: 'status', header: admin('status'), cell: (row) => <StatusBadge status={row.status} /> },
  ];
  const transactionColumns: Column<SupplierTransaction>[] = [
    {
      key: 'kind',
      header: t('what'),
      role: 'lead',
      cell: (row) => (
        <div>
          <span className="block font-semibold">{t(`kinds.${row.kind}`)}</span>
          <span className="block text-label text-ink-secondary">{row.number}</span>
        </div>
      ),
    },
    { key: 'on', header: t('date'), cell: (row) => dates.date(row.on) },
    { key: 'amount', header: t('amount'), align: 'end', cell: (row) => money(row.amountMinor) },
    {
      key: 'balance',
      header: t('balanceAfter'),
      align: 'end',
      cell: (row) => <span className="font-semibold">{money(row.balanceMinor)}</span>,
    },
  ];
  return (
    <>
      <PageHeader
        title={localized(supplier.name)}
        description={<StatusBadge status={supplier.status} />}
        action={
          can('procurement.manage') ? (
            <Button variant="secondary" onClick={() => setOpen('profile')}>
              <Pencil aria-hidden />
              {t('edit')}
            </Button>
          ) : null
        }
      />
      <div className="grid gap-4">
        <Figures>
          <Figure
            label={t('balance')}
            value={money(supplier.balanceMinor)}
            hint={
              supplier.creditMinor > 0
                ? t('credit', { amount: money(supplier.creditMinor) })
                : undefined
            }
          />
          <Figure label={t('ordered')} value={money(totals.orderedMinor)} />
          <Figure label={t('invoiced')} value={money(totals.invoicedMinor)} />
          <Figure
            label={t('paid')}
            value={money(totals.paidMinor)}
            hint={
              totals.creditedMinor > 0
                ? t('credited', { amount: money(totals.creditedMinor) })
                : undefined
            }
          />
        </Figures>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('contact')} />
            <div className="px-4 pb-3 md:px-6">
              <Facts
                items={[
                  [t('contactPerson'), supplier.contactPerson],
                  [t('phone'), supplier.phone],
                  [t('email'), supplier.email || '—'],
                  [t('address'), supplier.address || '—'],
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title={t('payment')}
              action={
                supplier.mayChangePayment ? (
                  <Button size="sm" variant="secondary" onClick={() => setOpen('payment')}>
                    {t('changePayment')}
                  </Button>
                ) : null
              }
            />
            <div className="px-4 pb-4 md:px-6">
              {supplier.payment ? (
                <Facts
                  items={[
                    [t('bankName'), supplier.payment.bankName || '—'],
                    [t('accountName'), supplier.payment.accountName || '—'],
                    [t('accountNumber'), supplier.payment.accountNumber || '—'],
                    [t('mobileNumber'), supplier.payment.mobileNumber || '—'],
                  ]}
                />
              ) : (
                <p className="flex items-start gap-2 text-ink-secondary">
                  {supplier.paymentHidden ? (
                    <LockKeyhole className="mt-0.5 size-5 shrink-0" aria-hidden />
                  ) : null}
                  {t(supplier.paymentHidden ? 'paymentHidden' : 'noPayment')}
                </p>
              )}
            </div>
          </Card>
        </div>
        <Card>
          <CardHeader title={t('transactions')} description={t('transactionsBody')} />
          {transactions.length > 0 ? (
            <DataTable
              caption={t('transactions')}
              columns={transactionColumns}
              rows={transactions}
              getKey={(row) => `${row.kind}-${row.id}`}
            />
          ) : (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noTransactions')}</p>
          )}
        </Card>
        <Card>
          <CardHeader title={t('orders')} />
          {orders.length > 0 ? (
            <DataTable
              caption={t('orders')}
              columns={orderColumns}
              rows={orders}
              getKey={(row) => row.id}
            />
          ) : (
            <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noOrders')}</p>
          )}
        </Card>
      </div>
      {open === 'profile' ? <SupplierForm row={supplier} onClose={() => setOpen(null)} /> : null}
      {open === 'payment' ? <PaymentInfoForm row={supplier} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
