import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requirePlatform } from '@/platform/session/platform';
import { PlansPage } from '@/sections/platform-administration/plans-page';
import { platformReads } from '@/sections/platform-administration/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_plans') };
}

export default async function PlansRoute() {
  const reads = platformReads(await requirePlatform('platform.billing.view'));
  return (
    <Prefetched reads={[reads.plans]}>
      <PlansPage />
    </Prefetched>
  );
}
