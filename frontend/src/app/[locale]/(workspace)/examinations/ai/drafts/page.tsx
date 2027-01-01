import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { DraftsPage } from '@/shared/ai/drafts-page';
import { draftKeys, draftQueryOf } from '@/shared/ai/query';
import { aiReads } from '@/shared/ai/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_ai_drafts') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('ai.questions', { anywhere: true });
  const address = await searchParams;
  const reads = aiReads(session);
  return (
    <Prefetched reads={[reads.drafts(draftQueryOf(queryFromPage(address, draftKeys)))]}>
      <DraftsPage />
    </Prefetched>
  );
}
