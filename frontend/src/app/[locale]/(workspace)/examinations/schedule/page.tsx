import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { SchedulePage } from '@/sections/examinations/schedule-page';
import { scheduleQueryOf } from '@/shared/examinations/query';
import { examinationReads } from '@/shared/examinations/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_exam_schedule') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('exams.view');
  const address = await searchParams;
  const reads = examinationReads(session);
  const word = (key: string) => {
    const value = address[key];
    return typeof value === 'string' ? value : undefined;
  };
  const { today } = await serverGet('/examinations/overview');
  return (
    <Prefetched
      reads={[reads.overview, reads.options, reads.schedule(scheduleQueryOf(word, today))]}
    >
      <SchedulePage today={today} />
    </Prefetched>
  );
}
