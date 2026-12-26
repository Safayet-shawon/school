import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { CalendarPage } from '@/sections/school-administration/calendar/calendar-page';
import { getInstitution } from '@/platform/tenancy/server';
import { monthQuery } from '@/sections/school-administration/calendar/event-rules';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_calendar') };
}

export default async function Page() {
  const session = await requireSession('calendar.view');
  const read = adminReads(session);
  const [reference, { weekStartsOn }] = await Promise.all([readReference(), getInstitution()]);
  return (
    <Prefetched
      reads={[
        read.reference,
        ...(reference
          ? [read.records('events', monthQuery(reference.today.slice(0, 7), weekStartsOn))]
          : []),
      ]}
    >
      <CalendarPage />
    </Prefetched>
  );
}
