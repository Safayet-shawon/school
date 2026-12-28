import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AdmitCardsPage } from '@/sections/examinations/admit-cards-page';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_admit_cards') };
}

export default async function Page() {
  const session = await requireSession('admit_cards.manage');
  const reads = examinationReads(session);
  return (
    <Prefetched reads={[reads.overview]}>
      <AdmitCardsPage />
    </Prefetched>
  );
}
