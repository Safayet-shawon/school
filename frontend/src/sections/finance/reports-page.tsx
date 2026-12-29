'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { IncomeStatement } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { DateInput } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import {
  useConcessionReport,
  useDaily,
  useFinanceOptions,
  useStatement,
} from '@/shared/finance/queries';
import { monthsOfYear, periodOf, statementOf } from '@/shared/finance/query';
import { PayrollNote } from '@/shared/finance/parts';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { ExportButton } from './export-button';

/** Reports to print or to save. All of them are added up from the same payments and postings. */
export function ReportsPage() {
  const t = useTranslations('Finance.reports');
  return (
    <>
      <div className="print:hidden">
        <PageHeader title={t('title')} description={t('about')} />
      </div>
      <PageTabs
        label={t('title')}
        tabs={[
          { value: 'daily', label: t('daily'), content: <Daily /> },
          { value: 'statement', label: t('statement'), content: <Statement /> },
          { value: 'concessions', label: t('concessions'), content: <Concessions /> },
        ]}
      />
    </>
  );
}

/** The controls stay on the screen, the sheet with the name of the school goes on the paper. */
function Sheet({
  controls,
  title,
  period,
  children,
}: {
  controls: ReactNode;
  title: string;
  period: string;
  children: ReactNode;
}) {
  const localized = useLocalized();
  const { institution } = useWorkspace();
  return (
    <Card className="print:border-0 print:shadow-none">
      <div className="flex flex-wrap items-end gap-3 px-4 py-4 md:px-6 print:hidden">
        {controls}
        <PrintButton />
      </div>
      <div className="border-t border-line px-4 py-5 md:px-6 print:border-0 print:p-0">
        <p className="hidden font-semibold text-signature print:block">
          {localized(institution.name)}
        </p>
        <h2 className="text-heading font-semibold">{title}</h2>
        <p className="mb-4 text-ink-secondary">{period}</p>
        {children}
      </div>
    </Card>
  );
}

function Rows({
  caption,
  rows,
  total,
}: {
  caption: string;
  rows: readonly (readonly [string, string, string])[];
  total?: readonly [string, string];
}) {
  return (
    <table className="w-full text-left">
      <caption className="pb-1 text-left font-semibold">{caption}</caption>
      <tbody>
        {rows.map(([key, label, value]) => (
          <tr key={key} className="border-t border-line">
            <th scope="row" className="py-2 pr-4 font-normal">
              {label}
            </th>
            <td className="py-2 text-right tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
      {total ? (
        <tfoot>
          <tr className="border-t-2 border-line-strong font-semibold">
            <th scope="row" className="py-2 pr-4">
              {total[0]}
            </th>
            <td className="py-2 text-right tabular-nums">{total[1]}</td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

const useLoading = () => {
  const common = useTranslations('Common');
  return (
    <Card>
      <SkeletonRows rows={6} label={common('loading')} />
    </Card>
  );
};

function Daily() {
  const t = useTranslations('Finance.reports');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const moment = useMoment();
  const money = useMoney();
  const today = useFinanceOptions().data?.today;
  const [on, setOn] = useState<string>();
  const query = useDaily(on);
  const loading = useLoading();
  return (
    <QueryView query={query} loading={loading}>
      {(data) => (
        <Sheet
          title={t('dailyTitle')}
          period={dates.date(data.on)}
          controls={
            <>
              <Field label={t('day')}>
                <DateInput
                  value={on ?? data.on}
                  max={today}
                  onChange={(event) => event.target.value && setOn(event.target.value)}
                />
              </Field>
              <ExportButton report="daily" query={{ on: data.on }} />
            </>
          }
        >
          <div className="grid items-start gap-6 lg:grid-cols-2 print:grid-cols-2">
            <Rows
              caption={t('byMethod')}
              rows={data.methods.map((row) => [
                row.method,
                `${words(`method.${row.method}`)} (${format.number(row.count)})`,
                money(row.amountMinor),
              ])}
              total={[t('collected'), money(data.collectedMinor)]}
            />
            <Rows
              caption={t('byCollector')}
              rows={data.collectors.map((row, index) => [
                String(index),
                `${localized(row.name)} (${format.number(row.count)})`,
                money(row.amountMinor),
              ])}
            />
          </div>
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-1">
            <div className="flex gap-2">
              <dt>{t('refundedDay')}</dt>
              <dd className="tabular-nums">{money(data.refundedMinor)}</dd>
            </div>
            <div className="flex gap-2 font-semibold">
              <dt>{t('netDay')}</dt>
              <dd className="tabular-nums">{money(data.netMinor)}</dd>
            </div>
          </dl>
          <h3 className="mt-6 mb-1 font-semibold">{t('receipts')}</h3>
          {data.receipts.length === 0 ? (
            <p className="text-ink-secondary">{t('noReceipts')}</p>
          ) : (
            <ul>
              {data.receipts.map((row) => (
                <li
                  key={row.id}
                  className="flex items-baseline justify-between gap-4 border-t border-line py-2"
                >
                  <span className="min-w-0">
                    <Link
                      href={`/finance/receipts/${row.id}`}
                      className="inline-flex min-h-11 items-center font-semibold hover:text-primary hover:underline md:min-h-0"
                    >
                      {row.number}
                    </Link>
                    <span className="block text-label text-ink-secondary">
                      {localized(row.student.name)} · {words(`method.${row.method}`)} ·{' '}
                      {moment(row.issuedAt)}
                    </span>
                  </span>
                  <span className="tabular-nums">{money(row.amountMinor)}</span>
                </li>
              ))}
            </ul>
          )}
        </Sheet>
      )}
    </QueryView>
  );
}

const whole = 'whole';

function Statement() {
  const t = useTranslations('Finance.reports');
  const words = useTranslations('Finance');
  const admin = useTranslations('Admin.common');
  const dates = useDates();
  const named = useNamed();
  const monthName = useMonthName();
  const params = useSearchParams();
  const options = useFinanceOptions().data;
  // A link from the dashboard brings its year and month along.
  const [asked, setAsked] = useState(() => statementOf((key) => params.get(key)));
  const query = useStatement(asked);
  const loading = useLoading();
  const year =
    options?.years.find(({ id }) => id === asked.yearId) ??
    options?.years.find(({ status }) => status === 'active');
  return (
    <QueryView query={query} loading={loading}>
      {(data) => (
        <Sheet
          title={t(asked.month ? 'statementMonth' : 'statementYear')}
          period={`${dates.date(data.from)} – ${dates.date(data.to)}`}
          controls={
            <>
              <Field label={admin('year')} className="w-56">
                <Select
                  options={named(options?.years)}
                  value={year?.id ?? ''}
                  onValueChange={(yearId) => setAsked({ yearId })}
                />
              </Field>
              <Field label={words('common.month')} className="w-52">
                <Select
                  options={[
                    { value: whole, label: t('wholeYear') },
                    ...monthsOfYear(year).map((value) => ({ value, label: monthName(value) })),
                  ]}
                  value={asked.month ?? whole}
                  onValueChange={(month) =>
                    setAsked({
                      ...(year ? { yearId: year.id } : {}),
                      ...(month === whole ? {} : { month }),
                    })
                  }
                />
              </Field>
              <ExportButton report="statement" query={asked} />
            </>
          }
        >
          <StatementBody data={data} />
        </Sheet>
      )}
    </QueryView>
  );
}

function StatementBody({ data }: { data: IncomeStatement }) {
  const t = useTranslations('Finance.reports');
  const localized = useLocalized();
  const money = useMoney();
  const rows = (lines: IncomeStatement['income']) =>
    lines.map(
      (line) =>
        [
          line.account.id,
          `${line.code} ${localized(line.account.name)}`,
          money(line.amountMinor),
        ] as const,
    );
  return (
    <>
      <PayrollNote included={data.payrollIncluded} className="mb-4" />
      <div className="grid items-start gap-6 lg:grid-cols-2 print:grid-cols-2">
        <Rows
          caption={t('income')}
          rows={rows(data.income)}
          total={[t('allIncome'), money(data.incomeMinor)]}
        />
        <Rows
          caption={t('expenses')}
          rows={rows(data.expenses)}
          total={[t('allExpenses'), money(data.expenseMinor)]}
        />
      </div>
      <p className="mt-5 flex justify-between border-y-2 border-line-strong py-2 text-lead font-semibold">
        <span>{t('net')}</span>
        <span className="tabular-nums">{money(data.netMinor)}</span>
      </p>
      <p className="mt-3 text-label text-ink-secondary">{t('accrual')}</p>
    </>
  );
}

function Concessions() {
  const t = useTranslations('Finance.reports');
  const words = useTranslations('Finance');
  const format = useFormat();
  const dates = useDates();
  const money = useMoney();
  const params = useSearchParams();
  const [asked, setAsked] = useState(() => periodOf((key) => params.get(key)));
  const query = useConcessionReport(asked);
  const loading = useLoading();
  return (
    <QueryView query={query} loading={loading}>
      {(data) => (
        <Sheet
          title={t('concessionsTitle')}
          period={`${dates.date(data.from)} – ${dates.date(data.to)}`}
          controls={
            <>
              {(['from', 'to'] as const).map((key) => (
                <Field key={key} label={words(`common.${key}`)}>
                  <DateInput
                    value={asked[key] ?? data[key]}
                    min={key === 'to' ? (asked.from ?? data.from) : undefined}
                    max={key === 'from' ? (asked.to ?? data.to) : undefined}
                    onChange={(event) =>
                      event.target.value &&
                      setAsked({
                        from: data.from,
                        to: data.to,
                        ...asked,
                        [key]: event.target.value,
                      })
                    }
                  />
                </Field>
              ))}
              <ExportButton report="concessions" query={asked} />
              <ExportButton report="refunds" query={asked} label={t('exportRefunds')} />
            </>
          }
        >
          <div className="grid items-start gap-6 lg:grid-cols-2 print:grid-cols-2">
            <Rows
              caption={t('discounts')}
              rows={data.concessions.map((row) => [
                row.kind,
                `${words(`adjustment.${row.kind}`)} (${format.number(row.count)})`,
                money(row.amountMinor),
              ])}
              total={[t('allDiscounts'), money(data.adjustedMinor)]}
            />
            <Rows
              caption={t('refunds')}
              rows={data.refunds.map((row) => [
                row.treatment,
                `${words(`treatment.${row.treatment}`)} (${format.number(row.count)})`,
                money(row.amountMinor),
              ])}
              total={[t('allRefunds'), money(data.refundedMinor)]}
            />
          </div>
        </Sheet>
      )}
    </QueryView>
  );
}
