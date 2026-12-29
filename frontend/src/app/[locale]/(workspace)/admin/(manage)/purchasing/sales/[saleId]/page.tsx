import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SalePage } from '@/sections/inventory/sale-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_store_sales') };
}

export default async function SaleRoute({ params }: { params: Promise<{ saleId: string }> }) {
  const { saleId } = await params;
  const reads = inventoryReads(await requireSession('procurement.approve'));
  return (
    <Prefetched reads={[reads.sale(saleId)]}>
      <SalePage saleId={saleId} />
    </Prefetched>
  );
}
