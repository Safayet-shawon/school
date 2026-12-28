import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MeetingsPage } from '@/shared/discipline/meeting-list';
import { meetingQueryOf } from '@/shared/discipline/query';
import { disciplineReads } from '@/shared/discipline/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_discipline_meetings') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('discipline.meetings', { anywhere: true });
  const address = await searchParams;
  const reads = disciplineReads(session);
  return (
    <Prefetched reads={[reads.meetings(meetingQueryOf(queryFromPage(address, ['status'])))]}>
      <MeetingsPage base="/leadership/discipline" />
    </Prefetched>
  );
}
