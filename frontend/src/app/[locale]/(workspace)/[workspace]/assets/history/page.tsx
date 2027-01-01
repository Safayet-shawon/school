import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { HistoryPage } from '@/sections/assets/history-page';
import { assetReads } from '@/sections/assets/reads';
import { historyKeys } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_history') };
}

export default async function HistoryRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/history'>) {
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const query = queryFromPage(await searchParams, historyKeys);
  return (
    <Prefetched reads={[reads.events(query)]}>
      <HistoryPage />
    </Prefetched>
  );
}
