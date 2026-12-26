import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ApplicationsPage } from '@/sections/school-administration/admission/applications-page';
import { applicationKeys, queryFromPage } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_applications') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, address] = await Promise.all([
    requireSession('admissions.view', { anywhere: true }),
    searchParams,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched
      reads={[read.applications(queryFromPage(address, applicationKeys)), read.reference]}
    >
      <ApplicationsPage />
    </Prefetched>
  );
}
