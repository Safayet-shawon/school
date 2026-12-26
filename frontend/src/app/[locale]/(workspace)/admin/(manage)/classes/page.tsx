import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ClassesPage } from '@/sections/school-administration/academics/classes-page';
import { firstRecords } from '@/sections/school-administration/kit/first-view';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_classes') };
}

export default async function Page() {
  const session = await requireSession('academics.view', { anywhere: true });
  const read = adminReads(session);
  const yearId = (await readReference())?.activeYearId ?? undefined;
  return (
    <Prefetched reads={[read.reference, read.records('sections', firstRecords({ yearId }))]}>
      <ClassesPage />
    </Prefetched>
  );
}
