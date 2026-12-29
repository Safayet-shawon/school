import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { EmployeesPage } from '@/sections/hr/employees-page';
import { queryFromPage } from '@/shared/records/first-view';
import { employeeKeys, employeeQueryOf } from '@/shared/staff/query';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_employees') };
}

export default async function EmployeesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('employees.view');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.employees(employeeQueryOf(queryFromPage(asked, employeeKeys)))]}>
      <EmployeesPage />
    </Prefetched>
  );
}
