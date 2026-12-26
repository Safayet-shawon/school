import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { RoutinesPage } from '@/sections/school-administration/planning/routines-page';
import { routineView } from '@/shared/academic-planning/first-view';
import { planningReads } from '@/shared/academic-planning/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_routines') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const session = await requireSession('timetables.view', { anywhere: true });
  const [params, reference, { weekStartsOn }] = await Promise.all([
    searchParams,
    readReference(),
    getInstitution(),
  ]);
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        ...(reference
          ? [
              planningReads(session).schedule(
                routineView(params, reference.today, weekStartsOn).query,
              ),
            ]
          : []),
      ]}
    >
      <RoutinesPage />
    </Prefetched>
  );
}
