import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { HistoryPage } from '@/sections/teacher/attendance/history-page';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_register_history') };
}

export default async function Page() {
  const session = await requireSession('attendance.view', { anywhere: true });
  return (
    <Prefetched reads={[adminReads(session).reference, teachingReads(session).classes]}>
      <HistoryPage />
    </Prefetched>
  );
}
