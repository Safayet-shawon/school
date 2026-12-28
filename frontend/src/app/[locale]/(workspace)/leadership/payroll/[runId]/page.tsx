import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PayrollRunPage } from '@/shared/staff/payroll-run-page';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_payroll_approvals') };
}

export default async function LeadershipPayrollRunRoute({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  const session = await requireSession('payroll.approve');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.run(runId)]}>
      <PayrollRunPage runId={runId} />
    </Prefetched>
  );
}
