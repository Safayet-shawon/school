import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { serverGet } from '@/api/server-client';
import { requireSession } from '@/platform/session/server';
import { EmployeePage } from '@/sections/hr/employee-page';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_hr_employees') };
}

export default async function EmployeeRoute({
  params,
}: {
  params: Promise<{ employeeId: string }>;
}) {
  const { employeeId } = await params;
  const session = await requireSession('employees.view');
  const reads = staffReads(session);
  const { date } = await serverGet('/hr/overview');
  return (
    <Prefetched reads={[reads.employee(employeeId)]}>
      <EmployeePage employeeId={employeeId} today={date} />
    </Prefetched>
  );
}
