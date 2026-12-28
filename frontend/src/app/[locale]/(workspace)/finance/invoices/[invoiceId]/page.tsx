import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { InvoicePage } from '@/sections/finance/invoice-page';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_invoices') };
}

export default async function InvoiceRoute({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.invoice(invoiceId)]}>
      <InvoicePage invoiceId={invoiceId} />
    </Prefetched>
  );
}
