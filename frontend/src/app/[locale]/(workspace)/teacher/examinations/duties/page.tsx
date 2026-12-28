import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { TeacherDutiesPage } from '@/shared/examinations/teacher-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_duties') };
}

export default async function Page() {
  const session = await requireSession('invigilation.own', { anywhere: true });
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.own]}>
      <TeacherDutiesPage />
    </Prefetched>
  );
}
