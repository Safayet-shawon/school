import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PublishedReportsPage } from '@/shared/ai/report/published-page';
import { aiReads } from '@/shared/ai/reads';
import { portalReads } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Portal.children'))('schoolReports') };
}

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const [session, { studentId }] = await Promise.all([requireSession(), params]);
  return (
    <Prefetched
      reads={[portalReads(session, studentId).children, aiReads(session).published(studentId)]}
    >
      <PublishedReportsPage />
    </Prefetched>
  );
}
