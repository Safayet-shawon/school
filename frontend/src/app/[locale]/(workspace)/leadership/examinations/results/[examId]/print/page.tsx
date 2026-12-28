import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ResultsPrintPage } from '@/shared/examinations/results-print';
import { resultQueryOf } from '@/shared/examinations/query';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_results') };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ examId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('results.view', { anywhere: true });
  const { examId } = await params;
  const address = await searchParams;
  const reads = examinationReads(session);
  const word = (key: string) => {
    const value = address[key];
    return typeof value === 'string' ? value : undefined;
  };
  return (
    <Prefetched
      reads={[
        reads.overview,
        reads.results(examId, resultQueryOf(word('version'), word('sectionId'))),
      ]}
    >
      <ResultsPrintPage key={examId} examId={examId} base="/leadership/examinations" />
    </Prefetched>
  );
}
