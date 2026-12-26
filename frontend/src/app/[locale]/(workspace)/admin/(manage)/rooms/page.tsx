import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RoomsPage } from '@/sections/school-administration/academics/rooms-page';
import { firstRecords } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_rooms') };
}

export default async function Page() {
  const session = await requireSession('academics.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.reference, read.records('rooms', firstRecords())]}>
      <RoomsPage />
    </Prefetched>
  );
}
