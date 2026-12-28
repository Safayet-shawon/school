import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { FeeSetupPage } from '@/sections/finance/fee-setup-page';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_setup') };
}

export default async function FeeSetupRoute() {
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.options, reads.categories, reads.accounts]}>
      <FeeSetupPage />
    </Prefetched>
  );
}
