import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { DutiesPage } from '@/sections/hr/duties-page';
import { queryFromPage } from '@/shared/records/first-view';
import { taskKeys, taskQueryOf } from '@/shared/staff/query';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_duties') };
}

export default async function DutiesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('employees.view');
  const reads = staffReads(session);
  const { date } = await serverGet('/hr/overview');
  return (
    <Prefetched reads={[reads.tasks(taskQueryOf(queryFromPage(asked, taskKeys)))]}>
      <DutiesPage today={date} />
    </Prefetched>
  );
}
