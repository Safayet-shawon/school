import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { AssetPage } from '@/sections/assets/asset-page';
import { assetReads } from '@/sections/assets/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_register') };
}

export default async function AssetRoute({
  params,
}: PageProps<'/[locale]/[workspace]/assets/register/[assetId]'>) {
  const { assetId } = await params;
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const { today } = await serverGet('/assets/overview');
  return (
    <Prefetched reads={[reads.record(assetId), reads.setup]}>
      <AssetPage assetId={assetId} today={today} />
    </Prefetched>
  );
}
