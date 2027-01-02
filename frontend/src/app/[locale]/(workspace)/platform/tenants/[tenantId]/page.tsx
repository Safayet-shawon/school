import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requirePlatform } from '@/platform/session/platform';
import { TenantPage } from '@/sections/platform-administration/tenant-page';
import { platformReads } from '@/sections/platform-administration/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_tenants') };
}

export default async function TenantRoute({ params }: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await params;
  const reads = platformReads(await requirePlatform('platform.institutions.view'));
  return (
    <Prefetched reads={[reads.tenant(tenantId)]}>
      <TenantPage tenantId={tenantId} />
    </Prefetched>
  );
}
