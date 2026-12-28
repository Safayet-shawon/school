'use client';

import { useTranslations } from 'next-intl';
import type { Invoice } from '@/api/types';
import { Checkbox } from '@/design-system/components/choice';
import { useLocalized } from '@/i18n/localized';
import { allocate } from '@/platform/finance/rules';
import { sumOf } from '@/platform/finance/money';
import { useDates } from '@/shared/forms/use-dates';
import { InvoiceBadge } from './badges';
import { useMoney } from './use-money';

/** What can still be paid on an invoice: due, and not already on its way with a provider. */
export const freeOf = (invoice: Pick<Invoice, 'dueMinor' | 'pendingMinor'>) =>
  invoice.dueMinor - invoice.pendingMinor;

export const openOf = (invoices: readonly Invoice[]) =>
  invoices
    .filter((row) => row.status !== 'cancelled' && freeOf(row) > 0)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.number.localeCompare(b.number));

export function InvoiceChoice({
  invoices,
  chosen,
  onChange,
}: {
  invoices: readonly Invoice[];
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const t = useTranslations('Finance.pay');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  return (
    <fieldset>
      <legend className="mb-1 text-label font-semibold">{t('choose')}</legend>
      <ul className="divide-y divide-line">
        {invoices.map((invoice) => (
          <li key={invoice.id} className="flex items-start justify-between gap-3 py-1">
            <Checkbox
              checked={chosen.includes(invoice.id)}
              onCheckedChange={(checked) =>
                onChange(
                  checked === true
                    ? [...chosen, invoice.id]
                    : chosen.filter((id) => id !== invoice.id),
                )
              }
              label={`${invoice.categories.map(({ name }) => localized(name)).join(', ')}, ${localized(invoice.period.name)}`}
              hint={t('invoiceHint', { number: invoice.number, date: dates.date(invoice.dueOn) })}
            />
            <span className="py-2.5 text-right">
              <span className="block font-semibold tabular-nums">{money(freeOf(invoice))}</span>
              <InvoiceBadge status={invoice.status} />
            </span>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/**
 * Shows where an amount goes before anything is sent. The API spreads it with the same rule: the
 * oldest due date first. Null when the amount is not possible.
 */
export const planOf = (
  invoices: readonly Invoice[],
  chosen: readonly string[],
  amount: number | null,
) =>
  amount === null
    ? null
    : allocate(
        amount,
        invoices
          .filter(({ id }) => chosen.includes(id))
          .map((row) => ({ ...row, freeMinor: freeOf(row) })),
      );

export const chosenTotal = (invoices: readonly Invoice[], chosen: readonly string[]) =>
  sumOf(
    invoices.filter(({ id }) => chosen.includes(id)),
    freeOf,
  );

export function AllocationList({
  plan,
  invoices,
}: {
  plan: readonly { invoiceId: string; amountMinor: number }[];
  invoices: readonly Invoice[];
}) {
  const t = useTranslations('Finance.pay');
  const localized = useLocalized();
  const money = useMoney();
  return (
    <div className="rounded-control bg-sunken px-4 py-3">
      <p className="text-label font-semibold">{t('goesTo')}</p>
      <ul className="mt-1 grid gap-1">
        {plan.map((part) => {
          const invoice = invoices.find(({ id }) => id === part.invoiceId)!;
          const left = freeOf(invoice) - part.amountMinor;
          return (
            <li key={part.invoiceId} className="flex flex-wrap justify-between gap-x-4">
              <span>
                {invoice.categories.map(({ name }) => localized(name)).join(', ')},{' '}
                {localized(invoice.period.name)}
              </span>
              <span className="tabular-nums">
                <span className="font-semibold">{money(part.amountMinor)}</span>
                <span className="text-label text-ink-secondary">
                  {' · '}
                  {left > 0 ? t('leaves', { amount: money(left) }) : t('settles')}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
