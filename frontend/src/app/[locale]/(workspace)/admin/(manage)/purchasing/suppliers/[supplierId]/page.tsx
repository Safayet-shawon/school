import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SupplierPage } from '@/sections/inventory/supplier-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_suppliers') };
}

export default async function SupplierRoute({
  params,
}: {
  params: Promise<{ supplierId: string }>;
}) {
  const { supplierId } = await params;
  const reads = inventoryReads(await requireSession('procurement.approve'));
  return (
    <Prefetched reads={[reads.supplier(supplierId)]}>
      <SupplierPage supplierId={supplierId} />
    </Prefetched>
  );
}
