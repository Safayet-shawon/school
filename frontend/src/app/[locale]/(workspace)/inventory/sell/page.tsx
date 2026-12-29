import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SellPage } from '@/sections/inventory/sell-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_store_sell') };
}

export default async function SellRoute() {
  const reads = inventoryReads(await requireSession('store.sell'));
  return (
    <Prefetched reads={[reads.catalog]}>
      <SellPage />
    </Prefetched>
  );
}
