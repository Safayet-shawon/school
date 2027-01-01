import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { EditNoticePage } from '@/sections/leadership/communications/editor';
import { leadershipReads } from '@/sections/leadership/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Leadership.editor'))('editTitle') };
}

export default async function EditNoticeRoute({
  params,
}: PageProps<'/[locale]/[workspace]/communications/[noticeId]/edit'>) {
  const reads = leadershipReads(await requireSession('notices.draft', { anywhere: true }));
  const { noticeId } = await params;
  const { today } = await serverGet('/communications/options');
  return (
    <Prefetched reads={[reads.notice(noticeId), reads.options]}>
      <EditNoticePage noticeId={noticeId} today={today} />
    </Prefetched>
  );
}
