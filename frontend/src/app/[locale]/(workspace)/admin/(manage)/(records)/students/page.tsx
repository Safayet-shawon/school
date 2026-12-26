import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { queryFromPage, studentKeys } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { StudentsPage } from '@/sections/school-administration/students/students-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_students') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, address] = await Promise.all([
    requireSession('students.view', { anywhere: true }),
    searchParams,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.students(queryFromPage(address, studentKeys)), read.reference]}>
      <StudentsPage />
    </Prefetched>
  );
}
