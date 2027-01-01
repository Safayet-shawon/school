import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AnalyticsPage } from '@/sections/leadership/analytics-page';
import { leadershipReads } from '@/sections/leadership/reads';
import {
  areaFrom,
  areasOf,
  isCountable,
  periodFrom,
  reportKeys,
} from '@/sections/leadership/views';
import { queryFromPage } from '@/shared/records/first-view';
import { StartPage } from '@/shared/shell/start-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_analytics') };
}

export default async function AnalyticsRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/analytics'>) {
  const session = await requireSession('leadership.view', { anywhere: true });
  const areas = areasOf(session);
  if (areas.length === 0) return <StartPage />;
  const values = queryFromPage(await searchParams, reportKeys);
  const wanted = areaFrom(values);
  const area = wanted && areas.includes(wanted) ? wanted : areas[0]!;
  const query = periodFrom(values);
  return (
    <Prefetched
      reads={[isCountable(query) ? leadershipReads(session).report(area, query) : undefined]}
    >
      <AnalyticsPage areas={areas} />
    </Prefetched>
  );
}
