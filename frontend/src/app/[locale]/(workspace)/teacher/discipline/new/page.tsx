import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { IncidentPage } from '@/shared/discipline/incident-form';
import { disciplineReads } from '@/shared/discipline/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_discipline') };
}

export default async function Page() {
  const session = await requireSession('discipline.report', { anywhere: true });
  const reads = disciplineReads(session);
  return (
    <Prefetched reads={[reads.overview, reads.courses]}>
      <IncidentPage />
    </Prefetched>
  );
}
