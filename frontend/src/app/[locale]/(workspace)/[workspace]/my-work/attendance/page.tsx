import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { MyAttendancePage } from '@/shared/my-work/attendance-page';
import { ownStaffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_my_attendance') };
}

export default async function MyAttendanceRoute() {
  const session = await requireSession('staff.self', { anywhere: true });
  const reads = ownStaffReads(session);
  const { today } = await serverGet('/me/staff');
  return (
    <Prefetched reads={[reads.corrections]}>
      <MyAttendancePage thisMonth={today.date.slice(0, 7)} />
    </Prefetched>
  );
}
