import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { FamilyFeesPage } from '@/shared/finance/family-fees';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.family'))('title') };
}

export default async function ChildFeesPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const session = await requireSession();
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.childFees(studentId)]}>
      <FamilyFeesPage studentId={studentId} />
    </Prefetched>
  );
}
