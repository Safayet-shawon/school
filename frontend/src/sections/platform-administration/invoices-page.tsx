'use client';

import { Ban, ReceiptText, Wallet } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { platformService as service, type PlatformInvoiceQuery } from '@/api/services/platform';
import type { PlatformInvoice, PlatformPaymentMethod } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { plainTaka } from '@/platform/finance/money';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink, Figure, Figures } from '@/shared/finance/parts';
import { RadioField, TextField } from '@/shared/forms/fields';
import { choice, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { choicesOf, invoiceStatuses, paymentMethods } from './choices';
import { InvoiceLines } from './invoice-lines';
import {
  InventedNote,
  InvoiceBadge,
  ListCard,
  LoadingCard,
  RowLink,
  Step,
  TenantLink,
  useDay,
  useMay,
  usePlatformMoney,
} from './parts';
import { useInvoice, useInvoices, usePlatformKey } from './queries';
import { amount, minorOf } from './schemas';
import { invoiceKeys } from './views';

export function InvoicesPage() {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const day = useDay();
  const money = usePlatformMoney();
  const list = useUrlList(invoiceKeys);
  const query = useInvoices(list.query as PlatformInvoiceQuery);
  return (
    <>
      <PageHeader title={t('invoices.title')} description={t('invoices.about')} />
      <ListCard
        title={t('invoices.title')}
        list={list}
        query={query}
        search={t('invoices.search')}
        filters={[
          {
            key: 'status',
            label: t('common.status'),
            all: t('common.allStatuses'),
            options: choicesOf(invoiceStatuses, (value) => t(`invoiceStatus.${value}`)),
          },
          {
            key: 'currency',
            label: t('common.currency'),
            all: t('common.allCurrencies'),
            options: choicesOf(['BDT', 'USD'] as const, (value) => t(`currency.${value}`)),
          },
        ]}
        empty={{ icon: ReceiptText, title: t('invoices.none'), body: t('invoices.noneBody') }}
        columns={[
          {
            key: 'number',
            header: t('invoices.number'),
            role: 'lead',
            cell: (row) => (
              <>
                <RowLink href={`/platform/invoices/${row.id}`}>{row.number}</RowLink>
                <span className="block text-label text-ink-secondary">
                  {localized(row.tenant.name)}
                </span>
              </>
            ),
          },
          {
            key: 'status',
            header: t('common.status'),
            cell: (row) => <InvoiceBadge status={row.status} />,
          },
          { key: 'due', header: t('invoices.dueOn'), cell: (row) => day(row.dueOn) },
          {
            key: 'total',
            header: t('invoices.total'),
            align: 'end',
            cell: (row) => money(row.totalMinor, row.currency),
          },
          {
            key: 'outstanding',
            header: t('common.outstanding'),
            align: 'end',
            cell: (row) =>
              row.outstandingMinor > 0 ? money(row.outstandingMinor, row.currency) : '—',
          },
        ]}
        getKey={(row) => row.id}
      />
      <InventedNote className="mt-4" />
    </>
  );
}

export function InvoicePage({ invoiceId }: { invoiceId: string }) {
  const t = useTranslations('Platform.invoices');
  const query = useInvoice(invoiceId);
  return (
    <>
      <BackLink href="/platform/invoices">{t('back')}</BackLink>
      <QueryView query={query} page loading={<LoadingCard />}>
        {(invoice) => <Invoice invoice={invoice} />}
      </QueryView>
    </>
  );
}

function Invoice({ invoice }: { invoice: PlatformInvoice }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const day = useDay();
  const may = useMay();
  const money = usePlatformMoney();
  const key = usePlatformKey('invoices', invoice.id);
  const [paying, setPaying] = useState(false);
  const write = (minor: number) => money(minor, invoice.currency);
  const open = may('platform.billing.manage') && invoice.outstandingMinor > 0;
  return (
    <>
      <PageHeader
        title={t('invoices.one', { number: invoice.number })}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <InvoiceBadge status={invoice.status} />
            {localized(invoice.tenant.name)}
          </span>
        }
        action={
          open ? (
            <>
              {invoice.payments.length === 0 ? (
                <Step
                  label={t('invoices.void')}
                  icon={<Ban aria-hidden />}
                  variant="secondary"
                  tone="danger"
                  title={t('invoices.voidTitle')}
                  description={t('invoices.voidBody')}
                  reason="required"
                  facts={[invoice.id, invoice.version]}
                  send={(reason, submissionKey) =>
                    service.voidInvoice(invoice.id, {
                      version: invoice.version,
                      submissionKey,
                      reason,
                    })
                  }
                  record={key}
                  done={t('invoices.voided')}
                />
              ) : null}
              <Button onClick={() => setPaying(true)}>
                <Wallet aria-hidden />
                {t('invoices.pay')}
              </Button>
            </>
          ) : null
        }
      />
      <InventedNote className="mb-4" />
      {invoice.voidReason ? (
        <Alert tone="info" className="mb-5" title={t('invoices.voided')}>
          {invoice.voidReason}
        </Alert>
      ) : null}
      <Figures>
        <Figure label={t('invoices.total')} value={write(invoice.totalMinor)} />
        <Figure label={t('invoices.paid')} value={write(invoice.paidMinor)} />
        <Figure
          label={t('common.outstanding')}
          value={write(invoice.outstandingMinor)}
          tone={invoice.status === 'overdue' ? 'danger' : undefined}
        />
        <Figure
          label={t('invoices.dueOn')}
          value={day(invoice.dueOn)}
          hint={t('invoices.issued', { day: day(invoice.issuedOn) })}
        />
      </Figures>
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title={t('invoices.lines')}
            description={t('invoices.period', {
              from: day(invoice.periodStart),
              to: day(invoice.periodEnd),
            })}
          />
          <InvoiceLines
            lines={invoice.lines}
            currency={invoice.currency}
            totalMinor={invoice.totalMinor}
          />
        </Card>
        <Card>
          <CardHeader
            title={t('invoices.payments')}
            description={<TenantLink tenant={invoice.tenant} />}
          />
          {invoice.payments.length === 0 ? (
            <p className="px-4 pb-5 text-label text-ink-secondary md:px-6">
              {t('invoices.noPayments')}
            </p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {invoice.payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-3 md:px-6"
                >
                  <span className="min-w-0">
                    <span className="block font-semibold">
                      {t(`paymentMethod.${payment.method}`)}
                    </span>
                    <span className="block text-label wrap-anywhere text-ink-secondary">
                      {day(payment.receivedOn)} · {payment.reference} ·{' '}
                      {localized(payment.recordedBy.name)}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{write(payment.amountMinor)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="px-4 pb-4 md:px-6">
            <RowLink href={`/platform/subscriptions/${invoice.subscriptionId}`}>
              {t('tenant.openSubscription')}
            </RowLink>
          </p>
        </Card>
      </div>
      {paying ? <PaymentForm invoice={invoice} onClose={() => setPaying(false)} /> : null}
    </>
  );
}

interface PaymentValues {
  amountMinor: string;
  method: PlatformPaymentMethod;
  reference: string;
}

function PaymentForm({ invoice, onClose }: { invoice: PlatformInvoice; onClose: () => void }) {
  const t = useTranslations('Platform');
  const money = usePlatformMoney();
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: PaymentValues) =>
      service.pay(invoice.id, {
        ...values,
        amountMinor: minorOf(values.amountMinor)!,
        version: invoice.version,
        submissionKey: keyFor([invoice.version, values]),
      }),
    usePlatformKey('invoices', invoice.id),
  );
  return (
    <FormDrawer<PaymentValues>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('invoices.pay')}
      description={t('invoices.payBody', {
        amount: money(invoice.outstandingMinor, invoice.currency),
      })}
      submitLabel={t('invoices.recordPayment')}
      schema={z.object({ amountMinor: amount(), method: choice(), reference: text() })}
      values={{
        amountMinor: plainTaka(invoice.outstandingMinor),
        method: 'bank',
        reference: '',
      }}
      onSubmit={(values) =>
        save.mutateAsync(values).then(() => toast.success(t('invoices.paymentRecorded')))
      }
    >
      <TextField
        name="amountMinor"
        label={t('invoices.amountIn', { currency: t(`currency.${invoice.currency}`) })}
        inputMode="decimal"
        required
        className="max-w-xs"
      />
      <RadioField
        name="method"
        label={t('invoices.method')}
        required
        options={choicesOf(paymentMethods, (value) => t(`paymentMethod.${value}`))}
      />
      <TextField
        name="reference"
        label={t('invoices.reference')}
        hint={t('invoices.referenceHint')}
        required
        most={120}
      />
    </FormDrawer>
  );
}
