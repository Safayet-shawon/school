import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { BatchPage } from '@/sections/finance/batch-page';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.bill'))('title') };
}

export default async function InvoiceBatchRoute() {
  const session = await requireSession('finance.bill');
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.options]}>
      <BatchPage />
    </Prefetched>
  );
}
