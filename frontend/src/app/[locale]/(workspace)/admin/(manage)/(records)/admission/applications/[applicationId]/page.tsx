import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ApplicationPage } from '@/sections/school-administration/admission/application-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_applications') };
}

export default async function Page({ params }: { params: Promise<{ applicationId: string }> }) {
  const [session, { applicationId }] = await Promise.all([
    requireSession('admissions.view', { anywhere: true }),
    params,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.application(applicationId)]}>
      <ApplicationPage applicationId={applicationId} />
    </Prefetched>
  );
}
