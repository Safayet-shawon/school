'use client';

import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { Link } from '@/i18n/navigation';
import { PayrollRunPage } from '@/shared/staff/payroll-run-page';
import { PayrollRunsPage } from '@/shared/staff/payroll-runs-page';
import { ExportButton } from './export-button';

/** The pages leadership opens as well, with the steps that only HR takes. */
export function HrPayrollRuns() {
  const t = useTranslations('Hr.payroll');
  return (
    <PayrollRunsPage
      action={
        <Button asChild size="lg" className="max-sm:w-full">
          <Link href="/hr/payroll/new">
            <Plus aria-hidden />
            {t('prepare')}
          </Link>
        </Button>
      }
    />
  );
}

export function HrPayrollRun({ runId }: { runId: string }) {
  return (
    <PayrollRunPage
      runId={runId}
      exportButton={<ExportButton report="payroll" query={{ runId }} />}
    />
  );
}
