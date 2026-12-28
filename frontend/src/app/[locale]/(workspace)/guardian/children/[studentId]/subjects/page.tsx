import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SubjectsPage } from '@/shared/portal/subjects-page';
import { portalReads } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_subjects') };
}

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const [session, { studentId }] = await Promise.all([requireSession(), params]);
  const read = portalReads(session, studentId);
  return (
    <Prefetched reads={[read.children, read.subjects]}>
      <SubjectsPage />
    </Prefetched>
  );
}
