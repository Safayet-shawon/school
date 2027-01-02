import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { TenantQuery } from '@/api/services/platform';
import { requirePlatform } from '@/platform/session/platform';
import { TenantsPage } from '@/sections/platform-administration/tenants-page';
import { platformReads } from '@/sections/platform-administration/reads';
import { tenantKeys } from '@/sections/platform-administration/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_tenants') };
}

export default async function TenantsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = platformReads(await requirePlatform('platform.institutions.view'));
  return (
    <Prefetched
      reads={[reads.tenants(queryFromPage(asked, tenantKeys) as TenantQuery), reads.options]}
    >
      <TenantsPage />
    </Prefetched>
  );
}
