import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { NewPaperPage } from '@/shared/examinations/paper-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_papers') };
}

export default async function Page() {
  const session = await requireSession('papers.manage', { anywhere: true });
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.overview]}>
      <NewPaperPage base="/teacher/examinations" />
    </Prefetched>
  );
}
