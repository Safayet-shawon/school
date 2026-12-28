import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ExamsPage } from '@/sections/examinations/exams-page';
import { examKeys, examQueryOf } from '@/shared/examinations/query';
import { examinationReads } from '@/shared/examinations/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_list') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('exams.view');
  const address = await searchParams;
  const reads = examinationReads(session);
  return (
    <Prefetched
      reads={[
        reads.options,
        reads.types,
        reads.exams(examQueryOf(queryFromPage(address, examKeys))),
      ]}
    >
      <ExamsPage />
    </Prefetched>
  );
}
