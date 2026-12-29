import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { OrderPage } from '@/sections/inventory/order-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_purchase_orders') };
}

export default async function OrderRoute({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const reads = inventoryReads(await requireSession('procurement.approve'));
  return (
    <Prefetched reads={[reads.order(orderId)]}>
      <OrderPage orderId={orderId} />
    </Prefetched>
  );
}
