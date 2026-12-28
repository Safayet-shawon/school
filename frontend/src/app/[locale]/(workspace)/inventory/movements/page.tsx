import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MovementsPage } from '@/sections/inventory/movements-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { movementKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_stock_movements') };
}

export default async function MovementsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('inventory.view'));
  return (
    <Prefetched reads={[reads.movements(queryFromPage(asked, movementKeys)), reads.setup]}>
      <MovementsPage />
    </Prefetched>
  );
}
