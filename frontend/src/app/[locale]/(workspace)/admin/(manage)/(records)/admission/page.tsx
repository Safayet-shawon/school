import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AdmissionOverviewPage } from '@/sections/school-administration/admission/overview-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_admission') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, { yearId }] = await Promise.all([
    requireSession('admissions.view', { anywhere: true }),
    searchParams,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched
      reads={[
        read.admissionOverview(typeof yearId === 'string' ? yearId : undefined),
        read.reference,
      ]}
    >
      <AdmissionOverviewPage />
    </Prefetched>
  );
}
