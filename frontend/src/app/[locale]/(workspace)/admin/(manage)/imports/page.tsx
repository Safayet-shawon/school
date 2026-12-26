import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ImportsPage } from '@/sections/school-administration/imports/imports-page';
import { pageSize } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_imports') };
}

export default async function Page() {
  const session = await requireSession('imports.manage');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.imports('setup', 1, pageSize)]}>
      <ImportsPage about="setup" />
    </Prefetched>
  );
}
