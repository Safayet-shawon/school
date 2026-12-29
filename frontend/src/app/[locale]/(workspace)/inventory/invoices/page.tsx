import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { InvoicesPage } from '@/sections/inventory/invoices-page';
import { inventoryReads } from '@/sections/inventory/reads';
import { partnerKeys } from '@/sections/inventory/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_supplier_invoices') };
}

export default async function InvoicesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = inventoryReads(await requireSession('procurement.view'));
  return (
    <Prefetched reads={[reads.invoices(queryFromPage(asked, partnerKeys))]}>
      <InvoicesPage />
    </Prefetched>
  );
}
