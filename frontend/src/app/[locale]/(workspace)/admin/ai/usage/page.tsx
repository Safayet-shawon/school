import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { UsagePage } from '@/shared/ai/usage-page';
import { aiReads } from '@/shared/ai/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_ai_usage') };
}

export default async function Page() {
  const session = await requireSession('ai.configure', { anywhere: true });
  const reads = aiReads(session);
  return (
    <Prefetched reads={[reads.usage, reads.settings]}>
      <UsagePage />
    </Prefetched>
  );
}
