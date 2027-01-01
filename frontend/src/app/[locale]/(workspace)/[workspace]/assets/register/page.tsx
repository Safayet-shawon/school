import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RegisterPage } from '@/sections/assets/register-page';
import { assetReads } from '@/sections/assets/reads';
import { registerKeys } from '@/sections/assets/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_register') };
}

export default async function RegisterRoute({
  searchParams,
}: PageProps<'/[locale]/[workspace]/assets/register'>) {
  const reads = assetReads(await requireSession('assets.view', { anywhere: true }));
  const query = queryFromPage(await searchParams, registerKeys);
  return (
    <Prefetched reads={[reads.records(query), reads.setup]}>
      <RegisterPage />
    </Prefetched>
  );
}
