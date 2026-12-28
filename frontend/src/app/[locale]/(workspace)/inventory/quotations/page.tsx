import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { QuotationsPage } from '@/sections/inventory/quotations-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { statusKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_quotations') };
}

export default async function QuotationsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('procurement.view'));
  return (
    <Prefetched reads={[reads.quotations(queryFromPage(asked, statusKeys))]}>
      <QuotationsPage />
    </Prefetched>
  );
}
