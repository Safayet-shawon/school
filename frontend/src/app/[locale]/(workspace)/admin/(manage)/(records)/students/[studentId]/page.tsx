import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { StudentPage } from '@/sections/school-administration/students/student-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Students.profile'))('tabs') };
}

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  const [session, { studentId }] = await Promise.all([
    requireSession('students.view', { anywhere: true }),
    params,
  ]);
  return (
    <Prefetched reads={[adminReads(session).student(studentId)]}>
      <StudentPage studentId={studentId} />
    </Prefetched>
  );
}
