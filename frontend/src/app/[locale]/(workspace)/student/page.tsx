import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { WorkspaceId } from '@/api/types';
import { hasModule } from '@/platform/access/modules';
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
  const has = (id: WorkspaceId) => hasModule(institution, id);
  return (
    <Prefetched
      reads={[
        read.record,
        read.homework,
        has('examinations') ? read.exams : undefined,
        read.support,
        has('examinations') ? read.results : undefined,
        has('finance') ? financeReads(session).ownFees : undefined,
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
