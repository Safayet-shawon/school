import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { CasePage } from '@/shared/discipline/case-page';
import { disciplineReads } from '@/shared/discipline/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_discipline') };
}

export default async function Page({ params }: { params: Promise<{ caseId: string }> }) {
  const session = await requireSession('discipline.view', { anywhere: true });
  const { caseId } = await params;
  const reads = disciplineReads(session);
  return (
    <Prefetched reads={[reads.overview, reads.case(caseId)]}>
      <CasePage key={caseId} caseId={caseId} base="/leadership/discipline" />
    </Prefetched>
  );
}
