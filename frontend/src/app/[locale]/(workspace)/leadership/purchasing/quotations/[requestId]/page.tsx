import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { QuotationPage } from '@/sections/inventory/quotation-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_quotations') };
}

export default async function QuotationRoute({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const reads = inventoryReads(await requireSession('procurement.approve'));
  return (
    <Prefetched reads={[reads.quotation(requestId)]}>
      <QuotationPage requestId={requestId} />
    </Prefetched>
  );
}
