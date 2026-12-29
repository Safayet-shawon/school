import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SetupPage } from '@/sections/inventory/setup-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_stock_setup') };
}

export default async function SetupRoute() {
  const reads = inventoryReads(await requireSession('inventory.view'));
  return (
    <Prefetched reads={[reads.setup]}>
      <SetupPage />
    </Prefetched>
  );
}
