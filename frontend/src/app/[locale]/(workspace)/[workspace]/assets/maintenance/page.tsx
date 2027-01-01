import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MaintenancePage } from '@/sections/assets/maintenance-page';
import { assetReads } from '@/sections/assets/reads';
import { workKeys } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_maintenance') };
}

export default async function MaintenanceRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/maintenance'>) {
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const query = queryFromPage(await searchParams, workKeys);
  return (
    <Prefetched reads={[reads.maintenance(query)]}>
      <MaintenancePage />
    </Prefetched>
  );
}
