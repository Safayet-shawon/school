import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SalesPage } from '@/sections/inventory/sales-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { saleKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_store_sales') };
}

export default async function SalesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('store.sell'));
  return (
    <Prefetched reads={[reads.sales(queryFromPage(asked, saleKeys))]}>
      <SalesPage />
    </Prefetched>
  );
}
