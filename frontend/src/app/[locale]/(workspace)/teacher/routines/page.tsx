import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { TeacherRoutinesPage } from '@/sections/teacher/routines-page';
import { datesOf } from '@/shared/academic-planning/dates';
import { planningReads } from '@/shared/academic-planning/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_routines') };
}

export default async function Page() {
  const session = await requireSession('timetables.view', { anywhere: true });
  const [reference, { weekStartsOn }] = await Promise.all([readReference(), getInstitution()]);
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        ...(reference
          ? [planningReads(session).ownRoutine(datesOf('week', reference.today, weekStartsOn))]
          : []),
      ]}
    >
      <TeacherRoutinesPage />
    </Prefetched>
  );
}
