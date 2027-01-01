import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MyAssetsPage } from '@/sections/assets/my-page';
import { assetReads } from '@/sections/assets/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_my_assets') };
}

export default async function MyAssetsRoute() {
  const reads = assetReads(await requireSession('staff.self', { anywhere: true }));
  return (
    <Prefetched reads={[reads.mine]}>
      <MyAssetsPage />
    </Prefetched>
  );
}
