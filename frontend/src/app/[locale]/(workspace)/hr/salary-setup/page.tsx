import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SalarySetupPage } from '@/sections/hr/salary-setup-page';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_salary_setup') };
}

export default async function SalarySetupRoute() {
  const session = await requireSession('salaries.view');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.components]}>
      <SalarySetupPage />
    </Prefetched>
  );
}
