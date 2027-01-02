import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requirePlatform } from '@/platform/session/platform';
import { OperationsPage } from '@/sections/platform-administration/operations-page';
import { platformReads } from '@/sections/platform-administration/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_operations') };
}

export default async function OperationsRoute() {
  const reads = platformReads(await requirePlatform('platform.operations.view'));
  return (
    <Prefetched reads={[reads.health]}>
      <OperationsPage />
    </Prefetched>
  );
}
