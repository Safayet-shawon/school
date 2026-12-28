'use client';

import { CreditCard } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { FamilyFees } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { PaymentBadge } from './badges';
import { FeeInvoices, FeeReceipts } from './fee-invoices';
import { BackLink, Figure } from './parts';
import { useFamilyFees } from './queries';
import { useMoney } from './use-money';

/** Where the fee pages of one reader are. A student has one place, a guardian one per child. */
export const feesPath = (studentId?: string) =>
  studentId ? `/guardian/children/${studentId}/fees` : '/student/fees';

/**
 * The fees of the signed-in student, or of one linked child. Phase 07 can place this page, or
 * only `FeeSummary`, inside its own dashboards.
 */
export function FamilyFeesPage({ studentId }: { studentId?: string }) {
  const t = useTranslations('Finance.family');
  const common = useTranslations('Common');
  const query = useFamilyFees(studentId);
  return (
    <>
      {studentId ? (
        <BackLink href={`/guardian/children/${studentId}`}>{t('backToChild')}</BackLink>
      ) : null}
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(fees) => <Fees fees={fees} studentId={studentId} />}
      </QueryView>
    </>
  );
}

function Fees({ fees, studentId }: { fees: FamilyFees; studentId?: string }) {
  const t = useTranslations('Finance.family');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const dates = useDates();
  const money = useMoney();
  const moment = useMoment();
  const base = feesPath(studentId);
  const payable = fees.canPay && fees.dueMinor > fees.pendingMinor;
  return (
    <>
      <PageHeader
        title={studentId ? t('childTitle', { name: localized(fees.student.name) }) : t('title')}
        description={t('about', { date: dates.date(fees.asOf.slice(0, 10)) })}
        action={
          payable ? (
            <Button asChild size="lg" className="max-sm:w-full">
              <Link href={`${base}/pay`}>
                <CreditCard aria-hidden />
                {t('pay')}
              </Link>
            </Button>
          ) : null
        }
      />
      <div className="grid gap-4">
        <FeeSummary fees={fees} />
        {fees.pendingMinor > 0 ? (
          <p className="text-label text-ink-secondary">
            {t('pending', { amount: money(fees.pendingMinor) })}
          </p>
        ) : null}
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Card>
            <CardHeader title={t('invoices')} />
            <FeeInvoices invoices={fees.invoices} />
          </Card>
          <div className="grid gap-4">
            {studentId && fees.payments.length > 0 ? (
              <Card>
                <CardHeader title={t('payments')} description={t('paymentsBody')} />
                <ul className="divide-y divide-line">
                  {fees.payments.map((payment) => (
                    <li key={payment.id}>
                      <Link
                        href={`${base}/pay/${payment.id}`}
                        className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3.5 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                      >
                        <span>
                          <span className="block font-semibold tabular-nums">
                            {money(payment.amountMinor)}
                          </span>
                          <span className="block text-label text-ink-secondary">
                            {words(`method.${payment.method}`)} · {moment(payment.startedAt)}
                          </span>
                        </span>
                        <PaymentBadge status={payment.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            <Card>
              <CardHeader title={t('receipts')} />
              <FeeReceipts receipts={fees.receipts} base={`${base}/receipts`} />
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}

/** Billed, paid and due in one row. Also meant for the family dashboards of Phase 07. */
export function FeeSummary({
  fees,
}: {
  fees: Pick<FamilyFees, 'billedMinor' | 'paidMinor' | 'dueMinor' | 'overdueMinor'>;
}) {
  const t = useTranslations('Finance.family');
  const money = useMoney();
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <Figure label={t('due')} value={money(fees.dueMinor)} />
      <Figure
        label={t('overdue')}
        value={money(fees.overdueMinor)}
        tone={fees.overdueMinor > 0 ? 'danger' : undefined}
      />
      <Figure label={t('paid')} value={money(fees.paidMinor)} />
      <Figure label={t('billed')} value={money(fees.billedMinor)} />
    </div>
  );
}
