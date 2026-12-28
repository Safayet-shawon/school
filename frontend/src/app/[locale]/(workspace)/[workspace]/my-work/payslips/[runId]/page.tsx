import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MyPayslipPage } from '@/shared/my-work/payslips-page';
import { ownStaffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Hr.payslip'))('title') };
}

export default async function MyPayslipRoute({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const session = await requireSession('staff.self', { anywhere: true });
  const reads = ownStaffReads(session);
  return (
    <Prefetched reads={[reads.payslip(runId)]}>
      <MyPayslipPage runId={runId} />
    </Prefetched>
  );
}
