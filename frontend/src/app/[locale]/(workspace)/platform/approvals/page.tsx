import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { PlatformRequestQuery } from '@/api/services/platform';
import { requirePlatform } from '@/platform/session/platform';
import { ApprovalsPage } from '@/sections/platform-administration/approvals-page';
import { platformReads } from '@/sections/platform-administration/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_approvals') };
}

export default async function ApprovalsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = platformReads(await requirePlatform('platform.institutions.view'));
  return (
    <Prefetched reads={[reads.lifecycle(queryFromPage(asked, ['status']) as PlatformRequestQuery)]}>
      <ApprovalsPage />
    </Prefetched>
  );
}
