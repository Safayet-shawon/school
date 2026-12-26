import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { getInstitution } from '@/platform/tenancy/server';
import { ApplyPage } from '@/sections/public-admission/apply-page';
import { admissionsRead } from '@/sections/public-admission/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Apply'))('applyTitle') };
}

export default async function Page() {
  const { id } = await getInstitution();
  return (
    <Prefetched reads={[admissionsRead(id)]}>
      <ApplyPage institutionId={id} />
    </Prefetched>
  );
}
