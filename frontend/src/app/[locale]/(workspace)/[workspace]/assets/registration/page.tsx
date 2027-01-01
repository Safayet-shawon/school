import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { canEverywhere } from '@/platform/access/permissions';
import { requireSession } from '@/platform/session/server';
import { RegistrationPage } from '@/sections/assets/registration-page';
import { assetReads } from '@/sections/assets/reads';
import { sourceKeys } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_registration') };
}

export default async function RegistrationRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/registration'>) {
  const session = await requireSession('assets.manage', { anywhere: true });
  const reads = assetReads(session);
  const { today } = await serverGet('/assets/overview');
  const query = queryFromPage(await searchParams, sourceKeys);
  return (
    <Prefetched
      reads={[
        ...(canEverywhere(session, 'assets.manage') ? [reads.sources(query)] : []),
        reads.setup,
      ]}
    >
      <RegistrationPage today={today} />
    </Prefetched>
  );
}
