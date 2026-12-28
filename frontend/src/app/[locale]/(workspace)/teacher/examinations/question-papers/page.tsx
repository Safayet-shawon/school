import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PapersPage } from '@/shared/examinations/papers-page';
import { paperKeys, paperQueryOf } from '@/shared/examinations/query';
import { examinationReads } from '@/shared/examinations/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_papers') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('papers.manage', { anywhere: true });
  const address = await searchParams;
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.papers(paperQueryOf(queryFromPage(address, paperKeys)))]}>
      <PapersPage base="/teacher/examinations" />
    </Prefetched>
  );
}
