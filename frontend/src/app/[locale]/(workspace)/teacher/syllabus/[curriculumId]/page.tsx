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

export default async function Page({ params }: { params: Promise<{ curriculumId: string }> }) {
  const session = await requireSession('curriculum.view', { anywhere: true });
  const { curriculumId } = await params;
  return (
    <Prefetched
      reads={[adminReads(session).reference, planningReads(session).syllabus(curriculumId)]}
    >
      <SyllabusPage key={curriculumId} curriculumId={curriculumId} base="/teacher/syllabus" />
    </Prefetched>
  );
}
