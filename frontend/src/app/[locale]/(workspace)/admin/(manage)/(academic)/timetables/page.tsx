import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { timetablesView } from '@/sections/school-administration/planning/first-view';
import { TimetablesPage } from '@/sections/school-administration/planning/timetables-page';
import { planningReads } from '@/shared/academic-planning/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_timetables') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const session = await requireSession('timetables.manage', { anywhere: true });
  const [params, reference] = await Promise.all([searchParams, readReference()]);
  const read = planningReads(session);
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        ...(reference ? [read.timetables(timetablesView(params, reference.activeYearId))] : []),
      ]}
    >
      <TimetablesPage />
    </Prefetched>
  );
}
