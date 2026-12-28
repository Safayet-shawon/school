import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { TeacherExamsPage } from '@/shared/examinations/teacher-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_exams') };
}

export default async function Page() {
  const session = await requireSession('exams.view', { anywhere: true });
  const reads = examinationReads(session);
  const { today } = await serverGet('/examinations/overview');
  return (
    <Prefetched reads={[reads.own]}>
      <TeacherExamsPage today={today} />
    </Prefetched>
  );
}
