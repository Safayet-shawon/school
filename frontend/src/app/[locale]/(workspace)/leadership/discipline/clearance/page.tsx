import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { ClearancePage } from '@/shared/discipline/clearance-page';
import { clearanceKeys, clearanceQueryOf } from '@/shared/discipline/query';
import { disciplineReads } from '@/shared/discipline/reads';
import { queryFromPage } from '@/shared/records/first-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_discipline_clearance') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireSession('discipline.clearance', { anywhere: true });
  const address = await searchParams;
  const reads = disciplineReads(session);
  return (
    <Prefetched
      reads={[
        reads.overview,
        reads.clearance(clearanceQueryOf(queryFromPage(address, clearanceKeys))),
        adminReads(session).reference,
      ]}
    >
      <ClearancePage />
    </Prefetched>
  );
}
