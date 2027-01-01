import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ReportDraftPage } from '@/shared/ai/report/draft-page';
import { aiReads } from '@/shared/ai/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_ai_reports') };
}

export default async function Page({ params }: { params: Promise<{ draftId: string }> }) {
  const session = await requireSession('ai.insights', { anywhere: true });
  const { draftId } = await params;
  const reads = aiReads(session);
  return (
    <Prefetched reads={[reads.report(draftId)]}>
      <ReportDraftPage draftId={draftId} />
    </Prefetched>
  );
}
