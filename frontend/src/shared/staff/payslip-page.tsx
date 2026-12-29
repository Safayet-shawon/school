'use client';

import { useTranslations } from 'next-intl';
import { useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '@/shared/academic-planning/print-parts';
import { BackLink } from '@/shared/finance/parts';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard } from './parts';
import { PayslipPaper } from './payslip-paper';
import { usePayslipOf } from './queries';

/** The payslip of somebody else, for the few people who may see salaries. */
export function PayslipPage({ runId, employeeId }: { runId: string; employeeId: string }) {
  const t = useTranslations('Hr.payroll');
  const { workspace } = useWorkspace();
  const query = usePayslipOf(runId, employeeId);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 print:hidden">
        <BackLink href={`/${workspace.slug}/payroll/${runId}`}>{t('backToRun')}</BackLink>
        <PrintButton />
      </div>
      <QueryView page query={query} loading={<LoadingCard rows={8} />}>
        {(slip) => <PayslipPaper slip={slip} />}
      </QueryView>
    </>
  );
}
