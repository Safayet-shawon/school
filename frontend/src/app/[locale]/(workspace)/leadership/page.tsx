import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { can } from '@/platform/access/permissions';
import { requireSession } from '@/platform/session/server';
import { LeadershipHome } from '@/sections/leadership/home-page';
import { leadershipReads } from '@/sections/leadership/reads';
import { isCountable, overviewKeys, periodFrom } from '@/sections/leadership/views';
import { LeadershipWords } from '@/sections/leadership/words';
import { queryFromPage } from '@/shared/records/first-view';
import { StartPage } from '@/shared/shell/start-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('leadership') };
}

export default async function LeadershipStartPage({
  searchParams,
}: PageProps<'/[locale]/leadership'>) {
  const session = await requireSession();
  if (!can(session, 'leadership.view')) return <StartPage />;
  const query = periodFrom(queryFromPage(await searchParams, overviewKeys));
  return (
    <LeadershipWords workspace="leadership">
      <Prefetched
        reads={[isCountable(query) ? leadershipReads(session).overview(query) : undefined]}
      >
        <LeadershipHome />
      </Prefetched>
    </LeadershipWords>
  );
}
