import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { canEverywhere } from '@/platform/access/permissions';
import { requireSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { StudentDashboard } from '@/sections/student/dashboard';
import { financeReads } from '@/shared/finance/reads';
import { noticesRead } from '@/shared/notices/reads';
import { portalReads, readSchoolDay } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('student') };
}

export default async function StudentStartPage() {
  const [session, day, institution] = await Promise.all([
    requireSession(),
    readSchoolDay(),
    getInstitution(),
  ]);
  const read = portalReads(session);
  const at = read.on(day, institution);
  return (
    <Prefetched
      reads={[
        read.record,
        read.homework,
        read.exams,
        read.support,
        read.results,
        financeReads(session).ownFees,
        at?.day,
        at?.nextLessons,
        at?.lately,
        at?.calendar,
        canEverywhere(session, 'notices.view') ? noticesRead(session) : undefined,
      ]}
    >
      <StudentDashboard />
    </Prefetched>
  );
}
