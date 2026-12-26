import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PoliciesPage } from '@/sections/school-administration/policies/policies-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_policies') };
}

export default async function Page() {
  const session = await requireSession('policies.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.policies, read.reference]}>
      <PoliciesPage />
    </Prefetched>
  );
}
