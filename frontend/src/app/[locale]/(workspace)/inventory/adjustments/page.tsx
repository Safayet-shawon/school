import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AdjustmentsPage } from '@/sections/inventory/adjustments-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_stock_adjustments') };
}

export default async function AdjustmentsRoute() {
  const reads = inventoryReads(await requireSession('inventory.view'));
  return (
    <Prefetched reads={[reads.setup]}>
      <AdjustmentsPage />
    </Prefetched>
  );
}
