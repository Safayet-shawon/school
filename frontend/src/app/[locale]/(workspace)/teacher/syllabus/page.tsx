import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { planningReads } from '@/shared/academic-planning/reads';
import { SyllabusListPage } from '@/shared/academic-planning/syllabus/syllabus-list';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_syllabus') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ yearId?: string }>;
}) {
  const session = await requireSession('curriculum.view', { anywhere: true });
  const [{ yearId }, reference] = await Promise.all([searchParams, readReference()]);
  const year = yearId ?? reference?.activeYearId ?? undefined;
  return (
    <Prefetched reads={[adminReads(session).reference, planningReads(session).syllabuses(year)]}>
      <SyllabusListPage base="/teacher/syllabus" />
    </Prefetched>
  );
}
