import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { RulesPage } from '@/sections/hr/rules-page';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_rules') };
}

export default async function RulesRoute() {
  const session = await requireSession('staff_attendance.view');
  const reads = staffReads(session);
  const { date } = await serverGet('/hr/overview');
  return (
    <Prefetched reads={[reads.policy]}>
      <RulesPage today={date} />
    </Prefetched>
  );
}
