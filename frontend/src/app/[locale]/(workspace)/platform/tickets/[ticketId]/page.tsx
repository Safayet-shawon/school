import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requirePlatform } from '@/platform/session/platform';
import { TicketPage } from '@/sections/platform-administration/tickets-page';
import { platformReads } from '@/sections/platform-administration/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_platform_tickets') };
}

export default async function TicketRoute({ params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = await params;
  const reads = platformReads(await requirePlatform('platform.support.view'));
  return (
    <Prefetched reads={[reads.ticket(ticketId)]}>
      <TicketPage ticketId={ticketId} />
    </Prefetched>
  );
}
