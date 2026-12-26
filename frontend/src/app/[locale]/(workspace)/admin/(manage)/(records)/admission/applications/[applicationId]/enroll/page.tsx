import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { EnrollPage } from '@/sections/school-administration/admission/enroll-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Admission.enroll'))('submit') };
}

export default async function Page({ params }: { params: Promise<{ applicationId: string }> }) {
  const [session, { applicationId }] = await Promise.all([
    requireSession('enrollments.manage', { anywhere: true }),
    params,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.application(applicationId), read.enrollmentOptions(applicationId)]}>
      <EnrollPage applicationId={applicationId} />
    </Prefetched>
  );
}
