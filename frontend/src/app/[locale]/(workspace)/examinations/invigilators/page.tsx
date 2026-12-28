import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { InvigilatorsPage } from '@/sections/examinations/invigilators-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_invigilators') };
}

export default async function Page() {
  const session = await requireSession('invigilation.manage');
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.overview]}>
      <InvigilatorsPage />
    </Prefetched>
  );
}
