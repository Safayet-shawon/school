'use client';

import { ChevronRight, HandCoins, ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import type { FinanceOverview } from '@/api/types';
import type { FinanceScope } from '@/api/services/finance';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { PaymentBadge } from '@/shared/finance/badges';
import { Figure, Figures, PayrollNote } from '@/shared/finance/parts';
import { useFinanceOptions, useFinanceOverview } from '@/shared/finance/queries';
import { drill, scopeKeys, scopeOf } from '@/shared/finance/query';
import { useMoney } from '@/shared/finance/use-money';
import { useScopeFilters } from '@/shared/finance/use-scope-filters';
import { ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { MonthChart } from './month-chart';

const base = '/finance';

/** What came in, what is still out and what waits for somebody. Each figure opens its list. */
export function FinanceHome() {
  const t = useTranslations('Finance.home');
  const common = useTranslations('Common');
  const can = useCan();
  const list = useUrlList(scopeKeys);
  const params = useSearchParams();
  const scope = scopeOf((key) => params.get(key));
  const query = useFinanceOverview(scope);
  const filters = useScopeFilters(useFinanceOptions().data, list.values);
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <>
            {can('finance.bill') ? (
              <Button asChild size="lg" variant="secondary" className="max-sm:w-full">
                <Link href={`${base}/invoices/batch`}>
                  <ReceiptText aria-hidden />
                  {t('bill')}
                </Link>
              </Button>
            ) : null}
            {can('finance.collect') ? (
              <Button asChild size="lg" className="max-sm:w-full">
                <Link href={`${base}/collect`}>
                  <HandCoins aria-hidden />
                  {t('collect')}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <Card className="mb-4">
        <ListToolbar
          filters={filters}
          values={list.values}
          onChange={list.setValue}
          onClear={list.filtered ? list.clear : undefined}
        />
      </Card>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(data) => (
          <div aria-busy={query.isPlaceholderData} className="grid gap-4 aria-busy:opacity-60">
            <Overview data={data} scope={scope} />
          </div>
        )}
      </QueryView>
    </>
  );
}

function Overview({ data, scope }: { data: FinanceOverview; scope: FinanceScope }) {
  const t = useTranslations('Finance.home');
  const format = useFormat();
  const money = useMoney();
  const day = { from: data.today.on, to: data.today.on };
  return (
    <>
      <PayrollNote included={data.ledger?.payrollIncluded ?? true} />
      <Figures>
        <Figure
          label={t('collected')}
          value={money(data.collectedMinor)}
          hint={
            data.refundedMinor > 0
              ? t('afterRefunds', { amount: money(data.refundedMinor) })
              : t('ofBilled', { amount: money(data.billedMinor) })
          }
          href={drill(`${base}/payments`, scope)}
        />
        <Figure
          label={t('outstanding')}
          value={money(data.outstandingMinor)}
          hint={t('invoices', { count: data.outstandingCount })}
          href={drill(`${base}/invoices`, scope, { status: 'open' })}
        />
        <Figure
          label={t('overdue')}
          value={money(data.overdueMinor)}
          tone={data.overdueMinor > 0 ? 'danger' : undefined}
          hint={t('invoices', { count: data.overdueCount })}
          href={drill(`${base}/invoices`, scope, { status: 'overdue' })}
        />
        {data.ledger ? (
          <Figure
            label={t('net')}
            value={money(data.ledger.netMinor)}
            hint={t('netHint', {
              income: money(data.ledger.incomeMinor),
              expenses: money(data.ledger.expenseMinor),
            })}
            href={drill(
              `${base}/reports`,
              { yearId: scope.yearId, month: scope.month },
              { tab: 'statement' },
            )}
          />
        ) : (
          <Figure label={t('net')} value="—" hint={t('netWhole')} />
        )}
      </Figures>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader title={t('trend')} />
          <MonthChart months={data.months} />
        </Card>
        <div className="grid gap-4">
          <Card>
            <CardHeader
              title={t('today')}
              description={t('receipts', { count: data.today.receipts })}
            />
            <div className="grid grid-cols-2 gap-3 px-4 pb-5 md:px-6">
              {(
                [
                  [
                    'cash',
                    data.today.cashMinor,
                    drill(`${base}/payments`, day, { method: 'cash', status: 'confirmed' }),
                  ],
                  ['simulatedToday', data.today.onlineMinor, `${base}/reports?tab=daily`],
                ] as const
              ).map(([key, value, href]) => (
                <Link
                  key={key}
                  href={href}
                  className="rounded-control border border-line p-3 hover:border-primary-line"
                >
                  <span className="block text-label text-ink-secondary">{t(key)}</span>
                  <span className="block text-heading font-semibold tabular-nums">
                    {money(value)}
                  </span>
                </Link>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader title={t('waiting')} />
            <ul className="divide-y divide-line">
              {(
                [
                  [
                    'discounts',
                    data.pending.discounts,
                    `${base}/requests?status=requested&kind=discount`,
                  ],
                  [
                    'scholarships',
                    data.pending.scholarships,
                    `${base}/requests?status=requested&kind=scholarship`,
                  ],
                  [
                    'corrections',
                    data.pending.corrections,
                    `${base}/requests?status=requested&kind=correction`,
                  ],
                  [
                    'refunds',
                    data.pending.refunds,
                    `${base}/requests?tab=refunds&status=requested`,
                  ],
                  [
                    'refundsToPay',
                    data.pending.refundsToPay,
                    `${base}/requests?tab=refunds&status=approved`,
                  ],
                  ['exceptions', data.pending.exceptions, `${base}/reconciliation?status=open`],
                ] as const
              ).map(([key, count, href]) => (
                <li key={key}>
                  <Link
                    href={href}
                    className="flex min-h-12 items-center gap-3 px-4 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                  >
                    <span className="flex-1">{t(key)}</span>
                    <span className="font-semibold tabular-nums">{format.number(count)}</span>
                    <ChevronRight className="size-4 text-ink-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <Recent payments={data.recent} href={drill(`${base}/payments`, scope)} />
    </>
  );
}

function Recent({ payments, href }: { payments: FinanceOverview['recent']; href: string }) {
  const t = useTranslations('Finance.home');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const money = useMoney();
  const moment = useMoment();
  return (
    <Card>
      <CardHeader
        title={t('recent')}
        action={
          <Button asChild size="sm" variant="secondary">
            <Link href={href}>{t('allPayments')}</Link>
          </Button>
        }
      />
      {payments.length === 0 ? (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noRecent')}</p>
      ) : (
        <ul className="divide-y divide-line">
          {payments.map((payment) => (
            <li key={payment.id}>
              <Link
                href={`${base}/payments/${payment.id}`}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">{localized(payment.student.name)}</span>
                  <span className="block text-label text-ink-secondary">
                    {payment.receiptNumber ?? payment.reference} ·{' '}
                    {words(`method.${payment.method}`)} ·{' '}
                    {moment(payment.confirmedAt ?? payment.startedAt)}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <PaymentBadge status={payment.status} />
                  <span className="font-semibold tabular-nums">{money(payment.amountMinor)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
