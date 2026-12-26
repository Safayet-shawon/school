import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { getInstitution } from '@/platform/tenancy/server';
import { AdmissionPage } from '@/sections/public-admission/admission-page';
import { admissionsRead } from '@/sections/public-admission/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Apply'))('title') };
}

export default async function Page() {
  const { id } = await getInstitution();
  return (
    <Prefetched reads={[admissionsRead(id)]}>
      <AdmissionPage institutionId={id} />
    </Prefetched>
  );
}
