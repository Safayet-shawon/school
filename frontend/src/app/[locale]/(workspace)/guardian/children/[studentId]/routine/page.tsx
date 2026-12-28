import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { RoutinePage } from '@/shared/portal/routine-page';
import { portalReads, readSchoolDay } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_routine') };
}

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const [session, { studentId }, day, institution] = await Promise.all([
    requireSession(),
    params,
    readSchoolDay(),
    getInstitution(),
  ]);
  const read = portalReads(session, studentId);
  const at = read.on(day, institution);
  return (
    <Prefetched reads={[read.children, read.record, at?.day, at?.week]}>
      <RoutinePage />
    </Prefetched>
  );
}
