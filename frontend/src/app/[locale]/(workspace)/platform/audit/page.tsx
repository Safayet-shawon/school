import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { PlatformAuditQuery } from '@/api/services/platform';
import { requirePlatform } from '@/platform/session/platform';
import { AuditPage } from '@/sections/platform-administration/audit-page';
import { platformReads } from '@/sections/platform-administration/reads';
import { auditKeys } from '@/sections/platform-administration/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_audit') };
}

export default async function AuditRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = platformReads(await requirePlatform('platform.audit.view'));
  return (
    <Prefetched
      reads={[reads.audit(queryFromPage(asked, auditKeys) as PlatformAuditQuery), reads.options]}
    >
      <AuditPage />
    </Prefetched>
  );
}
