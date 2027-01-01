import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { HubPage } from '@/sections/leadership/communications/hub-page';
import { leadershipReads } from '@/sections/leadership/reads';
import { noticeKeys } from '@/sections/leadership/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_communications') };
}

export default async function CommunicationsRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/communications'>) {
  const reads = leadershipReads(await requireSession('notices.draft', { anywhere: true }));
  return (
    <Prefetched reads={[reads.notices(queryFromPage(await searchParams, noticeKeys))]}>
      <HubPage />
    </Prefetched>
  );
}
