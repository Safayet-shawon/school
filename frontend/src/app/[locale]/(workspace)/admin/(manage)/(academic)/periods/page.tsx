import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { PeriodsPage } from '@/sections/school-administration/planning/periods/periods-page';
import { planningReads } from '@/shared/academic-planning/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_periods') };
}

export default async function Page() {
  const session = await requireSession('timetables.manage');
  return (
    <Prefetched
      reads={[adminReads(session).reference, planningReads(session).templates(undefined)]}
    >
      <PeriodsPage />
    </Prefetched>
  );
}
