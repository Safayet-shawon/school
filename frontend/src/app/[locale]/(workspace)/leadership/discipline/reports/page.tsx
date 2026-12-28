import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { DisciplineReportsPage } from '@/shared/discipline/reports-page';
import { disciplineReads } from '@/shared/discipline/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_discipline_reports') };
}

export default async function Page() {
  const session = await requireSession('discipline.export', { anywhere: true });
  const reads = disciplineReads(session);
  return (
    <Prefetched reads={[reads.overview, adminReads(session).reference]}>
      <DisciplineReportsPage />
    </Prefetched>
  );
}
