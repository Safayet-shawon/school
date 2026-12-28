import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { EventsPage } from '@/sections/hr/events-page';
import { queryFromPage } from '@/shared/records/first-view';
import { eventKeys, eventQueryOf } from '@/shared/staff/query';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_events') };
}

export default async function DeviceEventsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('staff_attendance.view');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.events(eventQueryOf(queryFromPage(asked, eventKeys)))]}>
      <EventsPage />
    </Prefetched>
  );
}
