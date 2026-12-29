import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { HrHome } from '@/sections/hr/home-page';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Hr.home'))('title') };
}

export default async function HrRoute() {
  const session = await requireSession('employees.view');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.overview]}>
      <HrHome />
    </Prefetched>
  );
}
