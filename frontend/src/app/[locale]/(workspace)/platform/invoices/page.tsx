import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { PlatformInvoiceQuery } from '@/api/services/platform';
import { requirePlatform } from '@/platform/session/platform';
import { InvoicesPage } from '@/sections/platform-administration/invoices-page';
import { platformReads } from '@/sections/platform-administration/reads';
import { invoiceKeys } from '@/sections/platform-administration/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_invoices') };
}

export default async function InvoicesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = platformReads(await requirePlatform('platform.billing.view'));
  return (
    <Prefetched reads={[reads.invoices(queryFromPage(asked, invoiceKeys) as PlatformInvoiceQuery)]}>
      <InvoicesPage />
    </Prefetched>
  );
}
