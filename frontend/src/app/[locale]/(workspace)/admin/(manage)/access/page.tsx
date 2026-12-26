import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AccessPage } from '@/sections/school-administration/access/access-page';
import { firstPage } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_access') };
}

export default async function Page() {
  const session = await requireSession('members.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.assignments(firstPage({ status: 'active' })), read.reference]}>
      <AccessPage />
    </Prefetched>
  );
}
