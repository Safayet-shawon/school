import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { VerificationsPage } from '@/sections/assets/verifications-page';
import { assetReads } from '@/sections/assets/reads';
import { checkKeys } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_verifications') };
}

export default async function VerificationsRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/verifications'>) {
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const query = queryFromPage(await searchParams, checkKeys);
  return (
    <Prefetched reads={[reads.verifications(query), reads.setup]}>
      <VerificationsPage />
    </Prefetched>
  );
}
