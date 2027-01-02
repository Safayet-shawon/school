import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { NewNoticePage } from '@/sections/leadership/communications/editor';
import { leadershipReads } from '@/sections/leadership/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Leadership.editor'))('newTitle') };
}

export default async function NewNoticeRoute() {
  const reads = leadershipReads(await requireSession('notices.draft', { anywhere: true }));
  // The school's own date, because a device clock can be wrong.
  const { today } = await serverGet('/communications/options');
  return (
    <Prefetched reads={[reads.options]}>
      <NewNoticePage today={today} />
    </Prefetched>
  );
}
