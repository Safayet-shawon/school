import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ShiftsPage } from '@/sections/school-administration/academics/shifts-page';
import { firstRecords } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_shifts') };
}

export default async function Page() {
  const session = await requireSession('academics.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.records('shifts', firstRecords())]}>
      <ShiftsPage />
    </Prefetched>
  );
}
