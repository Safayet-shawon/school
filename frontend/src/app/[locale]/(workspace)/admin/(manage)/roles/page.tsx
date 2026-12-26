import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { RolesPage } from '@/sections/school-administration/access/roles-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_roles') };
}

export default async function Page() {
  const session = await requireSession('members.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.roles]}>
      <RolesPage />
    </Prefetched>
  );
}
