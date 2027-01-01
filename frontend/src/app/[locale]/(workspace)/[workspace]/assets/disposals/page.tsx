import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { DisposalsPage } from '@/sections/assets/disposals-page';
import { assetReads } from '@/sections/assets/reads';
import { disposalKeys } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_disposals') };
}

export default async function DisposalsRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/disposals'>) {
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const query = queryFromPage(await searchParams, disposalKeys);
  return (
    <Prefetched reads={[reads.disposals(query)]}>
      <DisposalsPage />
    </Prefetched>
  );
}
