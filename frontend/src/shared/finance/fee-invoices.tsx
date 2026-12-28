'use client';

import { ChevronDown, ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Invoice, Receipt } from '@/api/types';
import { StateMessage } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';
import { useMoment } from '@/shared/records/use-moment';
import { InvoiceBadge } from './badges';
import { useMoney } from './use-money';

/** How the sum of an invoice came about, line by line. */
export function InvoiceBreakdown({ invoice }: { invoice: Invoice }) {
  const t = useTranslations('Finance.invoice');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const money = useMoney();
  const rows: [string, number][] = [
    [t('gross'), invoice.grossMinor],
    ...(invoice.adjustedMinor > 0
      ? [[t('adjusted'), -invoice.adjustedMinor] as [string, number]]
      : []),
    [t('billed'), invoice.billedMinor],
    [t('paid'), invoice.paidMinor],
    ...(invoice.pendingMinor > 0 ? [[t('pending'), invoice.pendingMinor] as [string, number]] : []),
  ];
  return (
    <dl className="divide-y divide-line">
      {invoice.lines.map((line) => (
        <div key={line.id} className="flex items-baseline justify-between gap-4 py-2">
          <dt>
            {localized(line.category.name)}
            {line.note ? (
              <span className="block text-caption text-ink-muted">{line.note}</span>
            ) : null}
          </dt>
          <dd className="tabular-nums">{money(line.amountMinor)}</dd>
        </div>
      ))}
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-4 py-2 text-ink-secondary"
        >
          <dt>{label}</dt>
          <dd className="tabular-nums">{money(value)}</dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-4 py-3 text-lead font-semibold">
        <dt>{t('due')}</dt>
        <dd className="tabular-nums">{money(invoice.dueMinor)}</dd>
      </div>
      {invoice.adjustments
        .filter(({ reversed }) => !reversed)
        .map((item) => (
          <div
            key={item.id}
            className="flex items-baseline justify-between gap-4 py-2 text-label text-ink-secondary"
          >
            <dt>
              {words(`adjustment.${item.kind}`)}
              {item.reason ? <span className="block text-caption">{item.reason}</span> : null}
            </dt>
            <dd className="tabular-nums">{money(-item.amountMinor)}</dd>
          </div>
        ))}
    </dl>
  );
}

/** The invoices of one student. Each opens in place, because a phone has no room for a table. */
export function FeeInvoices({ invoices }: { invoices: readonly Invoice[] }) {
  const t = useTranslations('Finance.family');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const [open, setOpen] = useState<string | null>(null);
  if (invoices.length === 0) {
    return <StateMessage icon={ReceiptText} title={t('noInvoices')} />;
  }
  return (
    <ul className="divide-y divide-line">
      {invoices.map((invoice) => {
        const shown = open === invoice.id;
        return (
          <li key={invoice.id}>
            <button
              type="button"
              aria-expanded={shown}
              onClick={() => setOpen(shown ? null : invoice.id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {invoice.categories.map(({ name }) => localized(name)).join(', ')}
                </span>
                <span className="block text-label text-ink-secondary">
                  {localized(invoice.period.name)} ·{' '}
                  {t('dueOn', { date: dates.date(invoice.dueOn) })}
                </span>
                <span className="mt-1.5 inline-block">
                  <InvoiceBadge status={invoice.status} />
                </span>
              </span>
              <span className="text-right">
                <span className="block font-semibold tabular-nums">
                  {money(invoice.dueMinor > 0 ? invoice.dueMinor : invoice.billedMinor)}
                </span>
                {invoice.dueMinor > 0 && invoice.paidMinor > 0 ? (
                  <span className="block text-caption text-ink-muted">
                    {t('ofBilled', { amount: money(invoice.billedMinor) })}
                  </span>
                ) : null}
              </span>
              <ChevronDown
                className={cn('size-5 shrink-0 transition-transform', shown && 'rotate-180')}
                aria-hidden
              />
            </button>
            {shown ? (
              <div className="bg-canvas px-4 py-3 md:px-6">
                <p className="text-label text-ink-secondary">{invoice.number}</p>
                <InvoiceBreakdown invoice={invoice} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function FeeReceipts({ receipts, base }: { receipts: readonly Receipt[]; base: string }) {
  const t = useTranslations('Finance.family');
  const words = useTranslations('Finance');
  const money = useMoney();
  const moment = useMoment();
  if (receipts.length === 0) {
    return <StateMessage icon={ReceiptText} title={t('noReceipts')} />;
  }
  return (
    <ul className="divide-y divide-line">
      {receipts.map((receipt) => (
        <li key={receipt.id}>
          <Link
            href={`${base}/${receipt.id}`}
            className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
          >
            <span className="min-w-0">
              <span className="block font-semibold">{receipt.number}</span>
              <span className="block text-label text-ink-secondary">
                {moment(receipt.issuedAt)} · {words(`method.${receipt.method}`)}
              </span>
              {receipt.refundedMinor > 0 ? (
                <span className="block text-label text-ink-secondary">
                  {t('refunded', { amount: money(receipt.refundedMinor) })}
                </span>
              ) : null}
            </span>
            <span className="font-semibold tabular-nums">{money(receipt.amountMinor)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
