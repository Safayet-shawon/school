import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { AttendancePage } from '@/sections/teacher/attendance/attendance-page';
import { missingRegisters, registersOf } from '@/sections/teacher/attendance/views';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_registers') };
}

export default async function Page() {
  const session = await requireSession('attendance.view', { anywhere: true });
  const reference = await readReference();
  const reads = teachingReads(session);
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        ...(reference
          ? [
              reads.registers(registersOf(reference.today)),
              reads.registers(missingRegisters(reference.today)),
            ]
          : []),
      ]}
    >
      <AttendancePage />
    </Prefetched>
  );
}
