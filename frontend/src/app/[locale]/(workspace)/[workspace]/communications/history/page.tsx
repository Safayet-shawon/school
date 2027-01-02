import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { HistoryPage } from '@/sections/leadership/communications/history-page';
import { leadershipReads } from '@/sections/leadership/reads';
import { deliveryKeys } from '@/sections/leadership/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Leadership.deliveries'))('title') };
}

export default async function MessageHistoryRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/communications/history'>) {
  const reads = leadershipReads(await requireSession('notices.draft', { anywhere: true }));
  return (
    <Prefetched reads={[reads.deliveries(queryFromPage(await searchParams, deliveryKeys))]}>
      <HistoryPage />
    </Prefetched>
  );
}
