import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RecordPage } from '@/sections/student/record-page';
import { ownReads } from '@/shared/student-records/own-reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_record') };
}

export default async function Page() {
  const session = await requireSession();
  return (
    <Prefetched reads={[ownReads(session).student]}>
      <RecordPage />
    </Prefetched>
  );
}
