import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { InvoicesPage } from '@/sections/finance/invoices-page';
import { financeReads } from '@/shared/finance/reads';
import { invoiceKeys, invoiceQueryOf } from '@/shared/finance/query';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_invoices') };
}

export default async function InvoicesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched
      reads={[reads.options, reads.invoices(invoiceQueryOf(queryFromPage(asked, invoiceKeys)))]}
    >
      <InvoicesPage />
    </Prefetched>
  );
}
