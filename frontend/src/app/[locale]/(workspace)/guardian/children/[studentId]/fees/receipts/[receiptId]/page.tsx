import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { FamilyReceiptPage } from '@/shared/finance/family-receipt';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.receipt'))('title') };
}

export default async function ChildReceiptPage({
  params,
}: {
  params: Promise<{ studentId: string; receiptId: string }>;
}) {
  const { studentId, receiptId } = await params;
  const session = await requireSession();
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.childFees(studentId)]}>
      <FamilyReceiptPage studentId={studentId} receiptId={receiptId} />
    </Prefetched>
  );
}
