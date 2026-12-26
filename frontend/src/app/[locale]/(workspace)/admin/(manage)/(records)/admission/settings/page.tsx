import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AdmissionSettingsPage } from '@/sections/school-administration/admission/settings-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_admission_settings') };
}

export default async function Page() {
  const read = adminReads(await requireSession('admissions.configure'));
  return (
    <Prefetched reads={[read.cycles, read.enrollmentRules, read.reference]}>
      <AdmissionSettingsPage />
    </Prefetched>
  );
}
