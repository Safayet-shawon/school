import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SeatingPage } from '@/sections/examinations/seating-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_seating') };
}

export default async function Page() {
  const session = await requireSession('seating.manage');
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.overview]}>
      <SeatingPage />
    </Prefetched>
  );
}
