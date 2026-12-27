import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { overviewView } from '@/sections/school-administration/planning/first-view';
import { AcademicsPage } from '@/sections/school-administration/planning/overview-page';
import { planningReads } from '@/shared/academic-planning/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_academics') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const session = await requireSession('academics.view', { anywhere: true });
  const params = await searchParams;
  const overview = planningReads(session).overviewAhead(overviewView(params, null));
  const reference = await readReference();
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        ...(reference ? [overview(overviewView(params, reference.activeYearId))] : []),
      ]}
    >
      <AcademicsPage />
    </Prefetched>
  );
}
