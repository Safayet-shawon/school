import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { CorrectionsPage } from '@/shared/examinations/corrections-page';
import { correctionKeys, correctionQueryOf } from '@/shared/examinations/query';
import { examinationReads } from '@/shared/examinations/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_corrections') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('result_corrections.request', { anywhere: true });
  const address = await searchParams;
  const reads = examinationReads(session);
  return (
    <Prefetched
      reads={[reads.corrections(correctionQueryOf(queryFromPage(address, correctionKeys)))]}
    >
      <CorrectionsPage />
    </Prefetched>
  );
}
