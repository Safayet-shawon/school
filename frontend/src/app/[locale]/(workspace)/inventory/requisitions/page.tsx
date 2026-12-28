import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RequisitionsPage } from '@/sections/inventory/requisitions-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { requisitionKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_requisitions') };
}

export default async function RequisitionsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('procurement.view'));
  return (
    <Prefetched reads={[reads.requisitions(queryFromPage(asked, requisitionKeys))]}>
      <RequisitionsPage />
    </Prefetched>
  );
}
