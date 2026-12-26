import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { CampusesPage } from '@/sections/school-administration/institution/campuses-page';
import { firstRecords } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_campuses') };
}

export default async function Page() {
  const session = await requireSession('settings.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.records('campuses', firstRecords())]}>
      <CampusesPage />
    </Prefetched>
  );
}
