import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import {
  guardianRequestKeys,
  queryFromPage,
} from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { GuardianRequestsPage } from '@/sections/school-administration/students/guardian-requests-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Portal.requests'))('officeTitle') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, address] = await Promise.all([
    requireSession('guardians.manage', { anywhere: true }),
    searchParams,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.guardianRequests(queryFromPage(address, guardianRequestKeys))]}>
      <GuardianRequestsPage />
    </Prefetched>
  );
}
