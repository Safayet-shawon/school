'use client';

import { ChevronRight, ReceiptText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';
import { useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { BackLink } from '@/shared/finance/parts';
import { useMoney, useMonthName } from '@/shared/finance/use-money';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { SettlementBadge } from '@/shared/staff/badges';
import { LoadingCard } from '@/shared/staff/parts';
import { PayslipPaper } from '@/shared/staff/payslip-paper';
import { useMyPayslip, useMyPayslips } from './queries';

export function MyPayslipsPage() {
  const t = useTranslations('Hr.my');
  const money = useMoney();
  const monthName = useMonthName();
  const moment = useMoment();
  const { workspace } = useWorkspace();
  const query = useMyPayslips();
  return (
    <>
      <PageHeader title={t('payslips')} description={t('payslipsBody')} />
      <QueryView query={query} loading={<LoadingCard rows={3} />}>
        {({ items }) => (
          <Card>
            {items.length === 0 ? (
              <StateMessage
                icon={ReceiptText}
                title={t('noPayslip')}
                description={t('noPayslipBody')}
              />
            ) : (
              <ul className="divide-y divide-line">
                {items.map((slip) => (
                  <li key={slip.runId}>
                    <Link
                      href={`/${workspace.slug}/my-work/payslips/${slip.runId}`}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-4 hover:bg-canvas focus-visible:-outline-offset-2 md:px-6"
                    >
                      <span className="min-w-0 flex-1 basis-40">
                        <span className="block font-semibold">{monthName(slip.month)}</span>
                        <span className="block text-label text-ink-secondary">
                          {slip.reference} · {moment(slip.publishedAt)}
                        </span>
                      </span>
                      <SettlementBadge status={slip.settlement} />
                      <span className="font-semibold tabular-nums">{money(slip.netMinor)}</span>
                      <ChevronRight className="size-4 text-ink-muted" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </QueryView>
    </>
  );
}

export function MyPayslipPage({ runId }: { runId: string }) {
  const t = useTranslations('Hr.my');
  const { workspace } = useWorkspace();
  const query = useMyPayslip(runId);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 print:hidden">
        <BackLink href={`/${workspace.slug}/my-work/payslips`}>{t('allPayslips')}</BackLink>
        <PrintButton />
      </div>
      <QueryView page query={query} loading={<LoadingCard rows={8} />}>
        {(slip) => <PayslipPaper slip={slip} />}
      </QueryView>
    </>
  );
}
