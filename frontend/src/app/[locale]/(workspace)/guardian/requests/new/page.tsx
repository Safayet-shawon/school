import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { NewRequestPage } from '@/sections/guardian/request-form';
import { portalReads, readSchoolDay } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Portal.requests'))('new') };
}

export default async function Page({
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
  return (
    <Prefetched reads={[read.children, read.on(day, institution)?.day]}>
      <NewRequestPage chosen={typeof child === 'string' ? child : null} />
    </Prefetched>
  );
}
