import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { getInstitution } from '@/platform/tenancy/server';
import { AdmitCardPage } from '@/shared/portal/admit-card-page';
import { portalReads, readSchoolDay } from '@/shared/portal/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Portal.exams'))('cardTitle') };
}

export default async function Page({ params }: { params: Promise<{ examId: string }> }) {
  const [session, { examId }, day, institution] = await Promise.all([
    requireSession(),
    params,
    readSchoolDay(),
    getInstitution(),
  ]);
  const read = portalReads(session);
  const at = read.on(day, institution);
  return (
    <Prefetched reads={[read.admitCard(examId), at?.day]}>
      <AdmitCardPage examId={examId} />
    </Prefetched>
  );
}
