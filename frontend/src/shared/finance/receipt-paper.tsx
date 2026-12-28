'use client';

import { useTranslations } from 'next-intl';
import type { Receipt } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { useMoment } from '@/shared/records/use-moment';
import { useMoney } from './use-money';

/** The receipt as it is printed. It is made from the payment and can never be typed. */
export function ReceiptPaper({ receipt }: { receipt: Receipt }) {
  const t = useTranslations('Finance.receipt');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const money = useMoney();
  const moment = useMoment();
  const { institution } = useWorkspace();
  const facts = [
    [t('student'), localized(receipt.student.name)],
    [t('studentId'), receipt.student.institutionalId],
    [
      t('class'),
      receipt.student.placement ? localized(receipt.student.placement.section.name) : '—',
    ],
    [t('receivedAt'), moment(receipt.issuedAt)],
    [t('method'), words(`method.${receipt.method}`)],
    [t('payment'), receipt.paymentReference],
    ...(receipt.providerReference ? [[t('transaction'), receipt.providerReference]] : []),
    ...(receipt.payerName ? [[t('payer'), receipt.payerName]] : []),
    [t('collectedBy'), localized(receipt.collectedBy)],
  ] as [string, string][];
  return (
    <Card className="mx-auto max-w-2xl p-5 sm:p-8 print:max-w-none print:border-0 print:p-0 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-signature pb-3">
        <div>
          <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
          <p className="text-caption text-ink-muted">{localized(institution.address)}</p>
        </div>
        <div className="text-right max-sm:text-left">
          <h1 className="text-heading font-semibold">{t('title')}</h1>
          <p className="tabular-nums">{receipt.number}</p>
        </div>
      </div>
      {receipt.simulated ? (
        <p className="mt-3">
          <Badge tone="warning">{t('simulated')}</Badge>
        </p>
      ) : null}
      <dl className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2 print:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-caption text-ink-muted">{label}</dt>
            <dd className="font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <table className="mt-5 w-full border-collapse text-left">
        <caption className="sr-only">{t('lines')}</caption>
        <thead>
          <tr className="border-b border-line-strong text-caption">
            <th scope="col" className="py-2 pr-2 font-semibold">
              {t('invoice')}
            </th>
            <th scope="col" className="py-2 pr-2 text-right font-semibold">
              {t('amount')}
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              {t('dueAfter')}
            </th>
          </tr>
        </thead>
        <tbody>
          {receipt.lines.map((line) => (
            <tr key={line.invoiceId} className="border-b border-line align-top">
              <th scope="row" className="py-2 pr-2 font-normal">
                <span className="block font-semibold">
                  {line.categories.map(({ name }) => localized(name)).join(', ')}
                </span>
                <span className="block text-caption text-ink-secondary">
                  {localized(line.period.name)} · {line.invoiceNumber}
                </span>
              </th>
              <td className="py-2 pr-2 text-right tabular-nums">
                {money(line.amountMinor, { exact: true })}
              </td>
              <td className="py-2 text-right tabular-nums">
                {money(line.dueAfterMinor, { exact: true })}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="text-lead font-semibold">
            <th scope="row" className="py-3 pr-2">
              {t('total')}
            </th>
            <td className="py-3 pr-2 text-right tabular-nums">
              {money(receipt.amountMinor, { exact: true })}
            </td>
            <td />
          </tr>
          {receipt.refundedMinor > 0 ? (
            <tr>
              <th scope="row" className="pr-2 font-normal">
                {t('refunded')}
              </th>
              <td className="pr-2 text-right tabular-nums">
                {money(-receipt.refundedMinor, { exact: true })}
              </td>
              <td />
            </tr>
          ) : null}
        </tfoot>
      </table>
      <div className="mt-12 flex justify-between gap-6 text-caption">
        <span className="max-w-xs text-ink-muted">{t('foot')}</span>
        <span className="w-40 self-end border-t border-ink pt-1 text-center">{t('signature')}</span>
      </div>
    </Card>
  );
}
