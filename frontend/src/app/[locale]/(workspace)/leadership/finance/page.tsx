import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RequestsPage } from '@/shared/finance/requests-page';
import { financeReads } from '@/shared/finance/reads';
import { concessionKeys, concessionQueryOf } from '@/shared/finance/query';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_approvals') };
}

export default async function LeadershipFinanceApprovals({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('finance.approve');
  const reads = financeReads(session);
  return (
    <Prefetched
      reads={[reads.concessions(concessionQueryOf(queryFromPage(asked, concessionKeys)))]}
    >
      <RequestsPage approving />
    </Prefetched>
  );
}
