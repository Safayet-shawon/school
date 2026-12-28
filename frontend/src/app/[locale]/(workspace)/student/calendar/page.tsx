import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { CalendarPage } from '@/shared/portal/calendar-page';
import { portalReads, readSchoolDay } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_calendar') };
}

export default async function Page() {
  const [session, day, institution] = await Promise.all([
    requireSession(),
    readSchoolDay(),
    getInstitution(),
  ]);
  const read = portalReads(session);
  const at = read.on(day, institution);
  return (
    <Prefetched reads={[at?.day, at?.year]}>
      <CalendarPage />
    </Prefetched>
  );
}
