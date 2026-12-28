import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ResultsListPage } from '@/shared/examinations/results-list';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_results') };
}

export default async function Page() {
  const session = await requireSession('results.view', { anywhere: true });
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.overview]}>
      <ResultsListPage base="/leadership/examinations" />
    </Prefetched>
  );
}
