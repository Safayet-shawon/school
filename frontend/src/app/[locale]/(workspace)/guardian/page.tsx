import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { GuardianDashboard } from '@/sections/guardian/dashboard';
import { portalReads, readSchoolDay } from '@/shared/portal/reads';
import { getInstitution } from '@/platform/tenancy/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WorkspaceNames'))('guardian') };
}

export default async function GuardianStartPage({
  searchParams,
}: {
  searchParams: Promise<{ child?: string | string[] }>;
}) {
  const [session, { child }, day, institution] = await Promise.all([
    requireSession(),
    searchParams,
    readSchoolDay(),
    getInstitution(),
  ]);
  const read = portalReads(session);
  // The cards of the chosen child ask for themselves, so nothing is read before the list of
  // linked children says that the child in the address is one of them.
  return (
    <Prefetched reads={[read.children, read.requests, read.on(day, institution)?.day]}>
      <GuardianDashboard chosen={typeof child === 'string' ? child : null} />
    </Prefetched>
  );
}
