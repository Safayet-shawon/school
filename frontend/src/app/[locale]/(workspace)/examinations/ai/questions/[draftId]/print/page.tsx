import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PaperPrintPage } from '@/shared/ai/paper/print-page';
import { aiReads } from '@/shared/ai/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_ai_questions') };
}

export default async function Page({ params }: { params: Promise<{ draftId: string }> }) {
  const session = await requireSession('ai.questions', { anywhere: true });
  const { draftId } = await params;
  const reads = aiReads(session);
  return (
    <Prefetched reads={[reads.paper(draftId)]}>
      <PaperPrintPage draftId={draftId} />
    </Prefetched>
  );
}
