import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { FamilyReceiptPage } from '@/shared/finance/family-receipt';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.receipt'))('title') };
}

export default async function StudentReceiptPage({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  const { receiptId } = await params;
  const session = await requireSession();
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.ownFees]}>
      <FamilyReceiptPage receiptId={receiptId} />
    </Prefetched>
  );
}
