'use client';

import { useTranslations } from 'next-intl';
import type { PurchaseOrder } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { Disclosure } from '@/design-system/components/collapsible';
import { useMoney } from '@/shared/finance/use-money';
import { useDates } from '@/shared/forms/use-dates';

/** The order as the supplier gets it. On screen it opens as a preview, on paper it stands alone. */
export function OrderPaper({ row }: { row: PurchaseOrder }) {
  const t = useTranslations('Inventory.orders');
  return (
    <>
      <div className="mt-4 print:hidden">
        <Disclosure title={t('preview')}>
          <div className="px-4 py-5 md:px-6">
            <Sheet row={row} />
          </div>
        </Disclosure>
      </div>
      <div className="hidden print:block" aria-hidden>
        <Sheet row={row} />
      </div>
    </>
  );
}

function Sheet({ row }: { row: PurchaseOrder }) {
  const t = useTranslations('Inventory.orders');
  const states = useTranslations('Inventory.status');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const { institution } = useWorkspace();
  const facts = [
    [t('supplier'), localized(row.supplier.name)],
    [t('orderedOn'), dates.date(row.createdAt.slice(0, 10))],
    [t('deliverTo'), localized(row.location.name)],
    [t('expectedOn'), dates.date(row.expectedOn)],
    [t('state'), states(row.status)],
  ] as const;
  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-signature pb-3">
        <div>
          <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
          <p className="text-caption text-ink-muted">{localized(institution.address)}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-heading font-semibold">{t('paperTitle')}</p>
          <p className="tabular-nums">{row.number}</p>
        </div>
      </div>
      <dl className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2 print:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-caption text-ink-muted">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <table className="mt-5 w-full border-collapse text-left">
        <caption className="sr-only">{t('goods')}</caption>
        <thead>
          <tr className="border-b border-line-strong text-caption">
            <th scope="col" className="py-2 pr-2 font-semibold">
              {t('item')}
            </th>
            <th scope="col" className="py-2 pr-2 text-right font-semibold">
              {t('quantity')}
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              {t('total')}
            </th>
          </tr>
        </thead>
        <tbody>
          {row.lines.map((line) => (
            <tr key={line.id} className="border-b border-line align-top">
              <th scope="row" className="py-2 pr-2 font-normal">
                <span className="block font-semibold">{localized(line.item.name)}</span>
                <span className="block text-caption text-ink-secondary">
                  {line.item.sku} · {t('each', { amount: money(line.unitPriceMinor) })}
                </span>
              </th>
              <td className="py-2 pr-2 text-right tabular-nums">
                {format.number(line.ordered - line.cancelled)} {localized(line.item.unit)}
              </td>
              <td className="py-2 text-right tabular-nums">
                {money(line.totalMinor, { exact: true })}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="text-lead font-semibold">
            <th scope="row" colSpan={2} className="py-3 pr-2">
              {t('total')}
            </th>
            <td className="py-3 text-right tabular-nums">
              {money(row.totalMinor, { exact: true })}
            </td>
          </tr>
        </tfoot>
      </table>
      {row.note ? <p className="mt-3 wrap-anywhere">{row.note}</p> : null}
      <div className="mt-12 flex justify-end text-caption">
        <span className="w-44 border-t border-ink pt-1 text-center">{t('signature')}</span>
      </div>
    </div>
  );
}
