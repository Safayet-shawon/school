import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { planningReads } from '@/shared/academic-planning/reads';
import { SyllabusPage } from '@/shared/academic-planning/syllabus/syllabus-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_syllabus') };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ curriculumId: string }>;
  searchParams: Promise<{ sectionId?: string }>;
}) {
  const session = await requireSession('curriculum.view', { anywhere: true });
  const [{ curriculumId }, { sectionId }] = await Promise.all([params, searchParams]);
  return (
    <Prefetched
      reads={[adminReads(session).reference, planningReads(session).syllabus(curriculumId)]}
    >
      <SyllabusPage
        key={curriculumId}
        curriculumId={curriculumId}
        base="/teacher/syllabus"
        sectionId={sectionId}
      />
    </Prefetched>
  );
}
