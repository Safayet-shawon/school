import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ChildrenPage } from '@/sections/guardian/children-page';
import { ownReads } from '@/shared/student-records/own-reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_children') };
}

export default async function Page() {
  const session = await requireSession();
  return (
    <Prefetched reads={[ownReads(session).children]}>
      <ChildrenPage />
    </Prefetched>
  );
}
