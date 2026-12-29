import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SuppliersPage } from '@/sections/inventory/suppliers-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { statusKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_suppliers') };
}

export default async function SuppliersRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('procurement.approve'));
  return (
    <Prefetched reads={[reads.suppliers(queryFromPage(asked, statusKeys))]}>
      <SuppliersPage />
    </Prefetched>
  );
}
