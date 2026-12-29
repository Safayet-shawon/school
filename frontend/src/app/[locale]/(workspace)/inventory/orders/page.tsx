import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { OrdersPage } from '@/sections/inventory/orders-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { partnerKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_purchase_orders') };
}

export default async function OrdersRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('procurement.view'));
  return (
    <Prefetched reads={[reads.orders(queryFromPage(asked, partnerKeys))]}>
      <OrdersPage />
    </Prefetched>
  );
}
