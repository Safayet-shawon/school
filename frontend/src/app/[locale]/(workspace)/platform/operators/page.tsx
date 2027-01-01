import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requirePlatform } from '@/platform/session/platform';
import { OperatorsPage } from '@/sections/platform-administration/operators-page';
import { platformReads } from '@/sections/platform-administration/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_operators') };
}

export default async function OperatorsRoute() {
  const reads = platformReads(await requirePlatform('platform.operators.view'));
  return (
    <Prefetched reads={[reads.operators, reads.options]}>
      <OperatorsPage />
    </Prefetched>
  );
}
