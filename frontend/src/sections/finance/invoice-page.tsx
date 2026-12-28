'use client';

import { BadgePercent, Ban, HandCoins } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { financeService as service } from '@/api/services/finance';
import type { Invoice } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { InvoiceBadge } from '@/shared/finance/badges';
import { InvoiceBreakdown } from '@/shared/finance/fee-invoices';
import { freeOf } from '@/shared/finance/invoice-choice';
import { BackLink, MoneyStep, StudentLine } from '@/shared/finance/parts';
import { useFinanceKeys, useInvoice } from '@/shared/finance/queries';
import { useMoney } from '@/shared/finance/use-money';
import { Facts } from '@/shared/forms/facts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { ConcessionButton } from './concession-form';

export function InvoicePage({ invoiceId }: { invoiceId: string }) {
  const t = useTranslations('Finance.invoices');
  const common = useTranslations('Common');
  const query = useInvoice(invoiceId);
  return (
    <>
      <BackLink href="/finance/invoices">{t('back')}</BackLink>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(invoice) => <Detail invoice={invoice} />}
      </QueryView>
    </>
  );
}

function Detail({ invoice }: { invoice: Invoice }) {
  const t = useTranslations('Finance.invoices');
  const words = useTranslations('Finance');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const money = useMoney();
  const can = useCan();
  const keys = useFinanceKeys();
  const open = invoice.status !== 'cancelled';
  const untouched = open && invoice.paidMinor === 0 && invoice.pendingMinor === 0;
  return (
    <>
      <PageHeader
        title={invoice.number}
        description={`${invoice.categories.map(({ name }) => localized(name)).join(', ')} · ${localized(invoice.period.name)}`}
        action={
          <>
            {open && freeOf(invoice) > 0 && can('finance.adjust') ? (
              <ConcessionButton studentId={invoice.student.id} invoice={invoice}>
                <BadgePercent aria-hidden />
                {t('askDiscount')}
              </ConcessionButton>
            ) : null}
            {untouched && can('finance.bill') ? (
              <MoneyStep
                label={t('cancel')}
                icon={<Ban aria-hidden />}
                variant="secondary"
                size="lg"
                tone="danger"
                title={t('cancelTitle', { number: invoice.number })}
                description={t('cancelBody')}
                reason="required"
                facts={[invoice.id, invoice.version]}
                send={(reason, submissionKey) =>
                  service.cancelInvoice(invoice.id, {
                    version: invoice.version,
                    submissionKey,
                    reason,
                  })
                }
                record={keys.invoice(invoice.id)}
                done={t('cancelled')}
              />
            ) : null}
            {open && freeOf(invoice) > 0 && can('finance.collect') ? (
              <Button asChild size="lg">
                <Link href={`/finance/collect?studentId=${invoice.student.id}`}>
                  <HandCoins aria-hidden />
                  {t('collect')}
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      {invoice.cancelledReason ? (
        <Alert tone="info" title={t('wasCancelled')} className="mb-4">
          {invoice.cancelledReason}
        </Alert>
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t('sums')} action={<InvoiceBadge status={invoice.status} />} />
          <div className="px-4 pb-5 md:px-6">
            <InvoiceBreakdown invoice={invoice} />
          </div>
        </Card>
        <div className="grid gap-4">
          <Card>
            <CardHeader title={words('common.student')} />
            <div className="px-4 pb-5 md:px-6">
              <StudentLine
                student={invoice.student}
                href={`/finance/students/${invoice.student.id}`}
              />
              <Facts
                items={[
                  [t('dueOn'), dates.date(invoice.dueOn)],
                  [t('issuedOn'), dates.date(invoice.issuedOn)],
                  [t('issuedBy'), localized(invoice.issuedBy)],
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title={t('payments')} />
            {invoice.payments.length === 0 ? (
              <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('noPayments')}</p>
            ) : (
              <ul className="divide-y divide-line">
                {invoice.payments.map((payment) => (
                  <li key={payment.paymentId}>
                    <Link
                      href={`/finance/payments/${payment.paymentId}`}
                      className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                    >
                      <span>
                        <span className="block font-semibold">{payment.receiptNumber}</span>
                        <span className="block text-label text-ink-secondary">
                          {words(`method.${payment.method}`)} · {moment(payment.at)}
                        </span>
                      </span>
                      <span className="text-right tabular-nums">
                        <span className="block font-semibold">{money(payment.amountMinor)}</span>
                        {payment.refundedMinor > 0 ? (
                          <span className="block text-label text-ink-secondary">
                            {money(-payment.refundedMinor)}
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
