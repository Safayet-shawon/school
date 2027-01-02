import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requirePlatform } from '@/platform/session/platform';
import { InvoicePage } from '@/sections/platform-administration/invoices-page';
import { platformReads } from '@/sections/platform-administration/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_invoices') };
}

export default async function InvoiceRoute({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  const reads = platformReads(await requirePlatform('platform.billing.view'));
  return (
    <Prefetched reads={[reads.invoice(invoiceId)]}>
      <InvoicePage invoiceId={invoiceId} />
    </Prefetched>
  );
}
