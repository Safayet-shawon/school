import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SubjectsPage } from '@/sections/school-administration/academics/subjects-page';
import { firstRecords } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_subjects') };
}

export default async function Page() {
  const session = await requireSession('academics.view', { anywhere: true });
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.reference, read.records('subjects', firstRecords())]}>
      <SubjectsPage />
    </Prefetched>
  );
}
