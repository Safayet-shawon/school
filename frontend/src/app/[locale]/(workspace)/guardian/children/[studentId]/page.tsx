import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ChildPage } from '@/sections/guardian/child-page';
import { ownReads } from '@/shared/student-records/own-reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_children') };
}

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const [session, { studentId }] = await Promise.all([requireSession(), params]);
  return (
    <Prefetched reads={[ownReads(session).children, ownReads(session).child(studentId)]}>
      <ChildPage studentId={studentId} />
    </Prefetched>
  );
}
