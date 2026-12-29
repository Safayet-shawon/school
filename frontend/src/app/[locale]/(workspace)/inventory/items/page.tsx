import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ItemsPage } from '@/sections/inventory/items-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { itemKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_stock_items') };
}

export default async function ItemsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('inventory.view'));
  return (
    <Prefetched reads={[reads.items(queryFromPage(asked, itemKeys)), reads.setup]}>
      <ItemsPage />
    </Prefetched>
  );
}
