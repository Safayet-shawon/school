import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { HrPayrollRun } from '@/sections/hr/payroll-pages';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_payroll') };
}

export default async function PayrollRunRoute({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const session = await requireSession('payroll.prepare');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.run(runId)]}>
      <HrPayrollRun runId={runId} />
    </Prefetched>
  );
}
