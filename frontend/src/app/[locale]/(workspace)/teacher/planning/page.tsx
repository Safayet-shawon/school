import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { planningReads } from '@/shared/academic-planning/reads';
import { PlansPage } from '@/shared/academic-planning/plans/plans-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_planning') };
}

export default async function Page() {
  const session = await requireSession('planning.view', { anywhere: true });
  return (
    <Prefetched reads={[planningReads(session).options]}>
      <PlansPage />
    </Prefetched>
  );
}
