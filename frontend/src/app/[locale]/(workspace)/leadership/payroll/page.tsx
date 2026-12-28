import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PayrollRunsPage } from '@/shared/staff/payroll-runs-page';
import { queryFromPage } from '@/shared/records/first-view';
import { runKeys, runQueryOf } from '@/shared/staff/query';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_payroll_approvals') };
}

export default async function LeadershipPayrollRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('payroll.approve');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.runs(runQueryOf(queryFromPage(asked, runKeys)))]}>
      <PayrollRunsPage approving />
    </Prefetched>
  );
}
