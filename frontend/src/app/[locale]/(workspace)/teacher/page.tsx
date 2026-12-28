import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { TeacherDashboard } from '@/sections/teacher/dashboard/teacher-dashboard';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('teacher') };
}

export default async function TeacherStartPage() {
  const session = await requireSession();
  return (
    <Prefetched reads={[teachingReads(session).day, adminReads(session).reference]}>
      <TeacherDashboard />
    </Prefetched>
  );
}
