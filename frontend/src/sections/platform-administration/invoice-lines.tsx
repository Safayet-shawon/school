'use client';

import { useTranslations } from 'next-intl';
import type { PlatformCurrency, PlatformInvoiceLine } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { usePlatformMoney } from './parts';

/** What is charged, line by line, and what it comes to. */
export function InvoiceLines({
  lines,
  currency,
  totalMinor,
}: {
  lines: readonly PlatformInvoiceLine[];
  currency: PlatformCurrency;
  totalMinor: number;
}) {
  const t = useTranslations('Platform.invoices');
  const format = useFormat();
  const money = usePlatformMoney();
  return (
    <dl className="px-4 pb-5 md:px-6">
      {lines.map((line) => (
        <div
          key={line.kind}
          className="flex items-baseline justify-between gap-x-6 border-b border-line py-2.5"
        >
          <dt className="min-w-0">
            {t(`line.${line.kind}`)}
            <span className="block text-label text-ink-secondary">
              {line.kind === 'discount'
                ? t('percent', { percent: format.number(line.quantity) })
                : t('times', {
                    quantity: format.number(line.quantity),
                    unit: money(line.unitMinor, currency),
                  })}
            </span>
          </dt>
          <dd className="shrink-0 tabular-nums">{money(line.amountMinor, currency)}</dd>
        </div>
      ))}
      <div className="flex items-baseline justify-between gap-x-6 pt-3 font-semibold">
        <dt>{t('total')}</dt>
        <dd className="text-heading tabular-nums">{money(totalMinor, currency)}</dd>
      </div>
    </dl>
  );
}
