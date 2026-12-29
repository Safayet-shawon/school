import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { SalaryPayoutPage } from '@/sections/finance/salaries-pages';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_salaries') };
}

export default async function SalaryPayoutRoute({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  const session = await requireSession('payroll.disburse');
  const reads = staffReads(session);
  const { today } = await serverGet('/finance/options');
  return (
    <Prefetched reads={[reads.payable(runId)]}>
      <SalaryPayoutPage runId={runId} today={today} />
    </Prefetched>
  );
}
