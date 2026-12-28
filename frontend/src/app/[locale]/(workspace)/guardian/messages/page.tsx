import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MessagesPage } from '@/sections/guardian/messages-page';
import { disciplineReads } from '@/shared/discipline/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_school_messages') };
}

export default async function Page() {
  const session = await requireSession('discipline.acknowledge', { anywhere: true });
  const reads = disciplineReads(session);
  return (
    <Prefetched reads={[reads.messages]}>
      <MessagesPage />
    </Prefetched>
  );
}
