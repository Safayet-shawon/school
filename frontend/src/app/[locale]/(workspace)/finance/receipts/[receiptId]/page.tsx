import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ReceiptPage } from '@/sections/finance/receipt-page';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.receipt'))('title') };
}

export default async function ReceiptRoute({ params }: { params: Promise<{ receiptId: string }> }) {
  const { receiptId } = await params;
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.receipt(receiptId)]}>
      <ReceiptPage receiptId={receiptId} />
    </Prefetched>
  );
}
