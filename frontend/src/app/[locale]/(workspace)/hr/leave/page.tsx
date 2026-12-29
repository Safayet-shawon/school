import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { LeavePage } from '@/sections/hr/requests-pages';
import { queryFromPage } from '@/shared/records/first-view';
import { requestKeys, requestQueryOf } from '@/shared/staff/query';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_leave') };
}

export default async function StaffLeaveRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('staff_leave.decide');
  const reads = staffReads(session);
  return (
    <Prefetched
      reads={[reads.leaveTypes, reads.leaves(requestQueryOf(queryFromPage(asked, requestKeys)))]}
    >
      <LeavePage />
    </Prefetched>
  );
}
