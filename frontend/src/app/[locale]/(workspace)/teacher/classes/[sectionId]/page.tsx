import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ClassPage } from '@/sections/teacher/classes/class-page';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_classes') };
}

export default async function Page({ params }: { params: Promise<{ sectionId: string }> }) {
  const [session, { sectionId }] = await Promise.all([requireSession(), params]);
  return (
    <Prefetched reads={[teachingReads(session).class(sectionId)]}>
      <ClassPage key={sectionId} sectionId={sectionId} />
    </Prefetched>
  );
}
