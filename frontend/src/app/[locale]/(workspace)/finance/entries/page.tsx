import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { EntriesPage } from '@/sections/finance/entries-page';
import { financeReads } from '@/shared/finance/reads';
import { entryKeys, entryQueryOf } from '@/shared/finance/query';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_entries') };
}

export default async function EntriesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched
      reads={[
        reads.options,
        reads.accounts,
        reads.entries(entryQueryOf(queryFromPage(asked, entryKeys))),
      ]}
    >
      <EntriesPage />
    </Prefetched>
  );
}
