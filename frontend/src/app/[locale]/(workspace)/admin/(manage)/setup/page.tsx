import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SetupPage } from '@/sections/school-administration/academics/setup-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_setup') };
}

export default async function Page() {
  const session = await requireSession('academics.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.reference, read.readiness]}>
      <SetupPage />
    </Prefetched>
  );
}
