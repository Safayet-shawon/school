import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { RegistrationPage } from '@/sections/school-administration/students/registration-sheet';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Students.registration'))('title') };
}

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const [session, { studentId }] = await Promise.all([
    requireSession('students.view', { anywhere: true }),
    params,
  ]);
  return (
    <Prefetched reads={[adminReads(session).registration(studentId)]}>
      <RegistrationPage studentId={studentId} />
    </Prefetched>
  );
}
