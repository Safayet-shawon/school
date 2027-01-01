import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AssetHome } from '@/sections/assets/home-page';
import { assetReads } from '@/sections/assets/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_assets') };
}

export default async function AssetHomeRoute() {
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  return (
    <Prefetched reads={[reads.overview]}>
      <AssetHome />
    </Prefetched>
  );
}
