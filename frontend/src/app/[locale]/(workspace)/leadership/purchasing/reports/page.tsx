import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ReportsPage } from '@/sections/inventory/reports-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_stock_reports') };
}

export default async function ReportsRoute() {
  const reads = inventoryReads(await requireSession('procurement.approve'));
  return (
    <Prefetched reads={[reads.stockReport]}>
      <ReportsPage />
    </Prefetched>
  );
}
