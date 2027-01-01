import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SetupPage } from '@/sections/assets/setup-page';
import { assetReads } from '@/sections/assets/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_setup') };
}

export default async function SetupRoute() {
  const reads = assetReads(await requireSession('assets.manage', { anywhere: true }));
  return (
    <Prefetched reads={[reads.setup]}>
      <SetupPage />
    </Prefetched>
  );
}
