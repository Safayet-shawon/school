import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { AttendancePage } from '@/sections/school-administration/attendance/attendance-page';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_registers') };
}

export default async function Page() {
  const session = await requireSession('attendance.report', { anywhere: true });
  const reference = await readReference();
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        ...(reference ? [teachingReads(session).daily(reference.today)] : []),
      ]}
    >
      <AttendancePage />
    </Prefetched>
  );
}
