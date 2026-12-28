import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ClassroomPage } from '@/sections/teacher/classroom/classroom-page';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Teaching.classroom'))('pageTitle') };
}

export default async function Page({ params }: { params: Promise<{ lessonId: string }> }) {
  const [session, { lessonId: raw }] = await Promise.all([requireSession(), params]);
  // The name of a lesson holds a sign that some browsers write as a code in the address.
  const lessonId = decodeURIComponent(raw);
  return (
    <Prefetched reads={[teachingReads(session).classroom(lessonId)]}>
      <ClassroomPage key={lessonId} lessonId={lessonId} />
    </Prefetched>
  );
}
