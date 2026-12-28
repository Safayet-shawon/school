import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { HeadsPage } from '@/shared/examinations/heads-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exams') };
}

export default async function Page() {
  const session = await requireSession('exams.view', { anywhere: true });
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.overview]}>
      <HeadsPage base="/leadership/examinations" />
    </Prefetched>
  );
}
