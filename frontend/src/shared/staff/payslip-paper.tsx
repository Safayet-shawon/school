'use client';

import { useTranslations } from 'next-intl';
import type { PayAmount, Payslip } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { useDates } from '@/shared/forms/use-dates';
import { useMoment } from '@/shared/records/use-moment';
import { SettlementBadge } from './badges';
import { useHours } from './parts';

/** The payslip as it is printed. It is a copy of the approved figures, so it never changes. */
export function PayslipPaper({ slip }: { slip: Payslip }) {
  const t = useTranslations('Hr.payslip');
  const localized = useLocalized();
  const money = useMoney();
  const monthName = useMonthName();
  const moment = useMoment();
  const dates = useDates();
  const format = useFormat();
  const hours = useHours();
  const { institution } = useWorkspace();
  const exact = (minor: number) => money(minor, { exact: true });
  const earnings: PayAmount[] = [
    { name: { en: t('base'), bn: t('base') }, amountMinor: slip.baseMinor },
    ...slip.allowances,
    ...slip.additions,
  ];
  const days = slip.attendance;
  return (
    <Card className="mx-auto max-w-3xl p-5 sm:p-8 print:max-w-none print:border-0 print:p-0 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-signature pb-3">
        <div>
          <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
          <p className="text-caption text-ink-muted">{localized(institution.address)}</p>
        </div>
        <div className="text-right max-sm:text-left">
          <h1 className="text-heading font-semibold">{t('title')}</h1>
          <p>{monthName(slip.month)}</p>
          <p className="text-caption text-ink-muted tabular-nums">{slip.reference}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-4 print:grid-cols-4">
        {(
          [
            ['name', localized(slip.employee.name)],
            ['id', slip.employee.employeeId],
            ['position', localized(slip.employee.title)],
            ['department', localized(slip.employee.department) || '—'],
          ] as const
        ).map(([key, value]) => (
          <div key={key}>
            <dt className="text-caption text-ink-muted">{t(key)}</dt>
            <dd className="font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 grid items-start gap-6 sm:grid-cols-2 print:grid-cols-2">
        <Amounts
          title={t('earnings')}
          rows={earnings}
          total={t('gross')}
          totalMinor={slip.grossMinor}
        />
        <Amounts
          title={t('deductions')}
          rows={slip.deductions}
          total={t('totalDeductions')}
          totalMinor={slip.deductionMinor}
        />
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-card bg-primary-soft px-4 py-3.5 print:border print:border-ink">
        <p className="font-semibold">{t('net')}</p>
        <p className="text-title font-semibold tabular-nums">{exact(slip.netMinor)}</p>
      </div>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 print:grid-cols-2">
        <section>
          <h2 className="font-semibold">{t('attendance')}</h2>
          {days.dutyDays > 0 && days.notRecordedDays === days.dutyDays ? (
            <p className="mt-1 text-label text-ink-secondary">{t('attendanceNotRecorded')}</p>
          ) : (
            <dl className="mt-1 divide-y divide-line text-label">
              {(
                [
                  ['dutyDays', format.number(days.dutyDays)],
                  ['present', format.number(days.presentDays)],
                  ['late', format.number(days.lateDays)],
                  ['absent', format.number(days.absentDays)],
                  ['paidLeave', format.number(days.paidLeaveDays)],
                  ['unpaidLeave', format.number(days.unpaidLeaveDays)],
                  // Only where there are any, so that the days still add up.
                  ['incomplete', days.incompleteDays > 0 && format.number(days.incompleteDays)],
                  ['notRecorded', days.notRecordedDays > 0 && format.number(days.notRecordedDays)],
                  ['worked', hours(days.workedMinutes)],
                ] as const
              )
                .filter(([, value]) => value !== false)
                .map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-4 py-1.5">
                    <dt className="text-ink-secondary">{t(key)}</dt>
                    <dd className="font-semibold tabular-nums">{value}</dd>
                  </div>
                ))}
            </dl>
          )}
        </section>
        <section>
          <h2 className="flex flex-wrap items-center gap-2 font-semibold">
            {t('payment')}
            <SettlementBadge status={slip.settlement} />
          </h2>
          {slip.payments.length === 0 ? (
            <p className="mt-1 text-label text-ink-secondary">{t('notPaid')}</p>
          ) : (
            <ul className="mt-1 divide-y divide-line text-label">
              {slip.payments.map((paid) => (
                <li key={paid.reference} className="flex justify-between gap-4 py-1.5">
                  <span className="min-w-0 wrap-anywhere text-ink-secondary">
                    {dates.date(paid.on)} · {paid.reference}
                  </span>
                  <span className="font-semibold tabular-nums">{exact(paid.amountMinor)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="mt-8 border-t border-line pt-3 text-caption text-ink-muted">
        {t('foot', { when: moment(slip.publishedAt) })}
      </p>
    </Card>
  );
}

function Amounts({
  title,
  rows,
  total,
  totalMinor,
}: {
  title: string;
  rows: readonly PayAmount[];
  total: string;
  totalMinor: number;
}) {
  const t = useTranslations('Hr.payslip');
  const localized = useLocalized();
  const money = useMoney();
  return (
    <table className="w-full border-collapse text-left">
      <caption className="border-b border-line-strong pb-1.5 text-left font-semibold">
        {title}
      </caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">{t('item')}</th>
          <th scope="col">{t('amount')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index} className="border-b border-line align-top">
            <th scope="row" className="py-2 pr-3 font-normal wrap-anywhere">
              {localized(row.name)}
            </th>
            <td className="py-2 text-right tabular-nums">
              {money(row.amountMinor, { exact: true })}
            </td>
          </tr>
        ))}
        {rows.length === 0 ? (
          <tr className="border-b border-line">
            <td colSpan={2} className="py-2 text-ink-secondary">
              {t('none')}
            </td>
          </tr>
        ) : null}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" className="py-2 pr-3">
            {total}
          </th>
          <td className="py-2 text-right font-semibold tabular-nums">
            {money(totalMinor, { exact: true })}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
