import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { PrintPage } from '@/sections/assets/print-page';
import { assetReads } from '@/sections/assets/reads';
import { registerKeys, sheetSize } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_register') };
}

export default async function PrintRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/register/print'>) {
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const { today } = await serverGet('/assets/overview');
  const query = queryFromPage(await searchParams, registerKeys);
  return (
    <Prefetched reads={[reads.records({ ...query, pageSize: sheetSize }), reads.setup]}>
      <PrintPage today={today} />
    </Prefetched>
  );
}
