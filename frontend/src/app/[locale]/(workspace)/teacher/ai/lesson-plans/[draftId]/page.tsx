import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { LessonDraftPage } from '@/shared/ai/lesson/draft-page';
import { aiReads } from '@/shared/ai/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_ai_lessons') };
}

export default async function Page({ params }: { params: Promise<{ draftId: string }> }) {
  const session = await requireSession('ai.lessons', { anywhere: true });
  const { draftId } = await params;
  const reads = aiReads(session);
  return (
    <Prefetched reads={[reads.lesson(draftId)]}>
      <LessonDraftPage draftId={draftId} />
    </Prefetched>
  );
}
