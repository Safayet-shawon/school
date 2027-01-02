import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import type { TicketQuery } from '@/api/services/platform';
import { requirePlatform } from '@/platform/session/platform';
import { TicketsPage } from '@/sections/platform-administration/tickets-page';
import { platformReads } from '@/sections/platform-administration/reads';
import { ticketKeys } from '@/sections/platform-administration/views';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_tickets') };
}

export default async function TicketsRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const reads = platformReads(await requirePlatform('platform.support.view'));
  return (
    <Prefetched
      reads={[reads.tickets(queryFromPage(asked, ticketKeys) as TicketQuery), reads.options]}
    >
      <TicketsPage />
    </Prefetched>
  );
}
