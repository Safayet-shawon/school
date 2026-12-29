import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ItemPage } from '@/sections/inventory/item-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_stock_items') };
}

export default async function ItemRoute({ params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  const reads = inventoryReads(await requireSession('inventory.view'));
  return (
    <Prefetched reads={[reads.item(itemId)]}>
      <ItemPage itemId={itemId} />
    </Prefetched>
  );
}
