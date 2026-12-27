import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';
import { SubstitutesPage } from '@/sections/school-administration/planning/substitutes-page';
import { planningReads } from '@/shared/academic-planning/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_substitutes') };
}

export default async function Page() {
  const session = await requireSession('cover.assign', { anywhere: true });
  const reference = await readReference();
  return (
    <Prefetched
      reads={[
        adminReads(session).reference,
        ...(reference ? [planningReads(session).coverDay(reference.today)] : []),
      ]}
    >
      <SubstitutesPage />
    </Prefetched>
  );
}
