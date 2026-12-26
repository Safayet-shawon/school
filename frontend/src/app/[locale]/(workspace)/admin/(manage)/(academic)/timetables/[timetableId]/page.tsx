import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { TimetablePage } from '@/sections/school-administration/planning/builder/timetable-page';
import { planningReads } from '@/shared/academic-planning/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_timetables') };
}

export default async function Page({ params }: { params: Promise<{ timetableId: string }> }) {
  const { timetableId } = await params;
  const session = await requireSession('timetables.manage', { anywhere: true });
  const read = planningReads(session);
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        read.timetable(timetableId),
        read.templates(undefined),
      ]}
    >
      <TimetablePage timetableId={timetableId} />
    </Prefetched>
  );
}
