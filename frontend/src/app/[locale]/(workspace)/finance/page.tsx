import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { FinanceHome } from '@/sections/finance/home-page';
import { financeReads } from '@/shared/finance/reads';
import { scopeOf } from '@/shared/finance/query';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.home'))('title') };
}

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched
      reads={[reads.options, reads.overview(scopeOf((key) => asked[key] as string | undefined))]}
    >
      <FinanceHome />
    </Prefetched>
  );
}
