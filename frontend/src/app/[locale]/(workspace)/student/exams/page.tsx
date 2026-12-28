import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ExamsPage } from '@/shared/portal/exams-page';
import { portalReads } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_exam_schedule') };
}

export default async function Page() {
  const session = await requireSession();
  const read = portalReads(session);
  return (
    <Prefetched reads={[read.exams]}>
      <ExamsPage />
    </Prefetched>
  );
}
