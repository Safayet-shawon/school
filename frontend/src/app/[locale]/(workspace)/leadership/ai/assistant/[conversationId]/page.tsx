import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AssistantPage } from '@/shared/ai/assistant-page';
import { aiReads } from '@/shared/ai/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_ai_assistant') };
}

export default async function Page({ params }: { params: Promise<{ conversationId: string }> }) {
  const session = await requireSession('ai.assistant', { anywhere: true });
  const { conversationId } = await params;
  const reads = aiReads(session);
  return (
    <Prefetched reads={[reads.options, reads.conversations, reads.conversation(conversationId)]}>
      <AssistantPage conversationId={conversationId} />
    </Prefetched>
  );
}
