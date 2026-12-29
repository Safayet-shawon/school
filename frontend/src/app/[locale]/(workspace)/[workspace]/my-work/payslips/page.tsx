import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MyPayslipsPage } from '@/shared/my-work/payslips-page';
import { ownStaffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_my_payslips') };
}

export default async function MyPayslipsRoute() {
  const session = await requireSession('staff.self', { anywhere: true });
  const reads = ownStaffReads(session);
  return (
    <Prefetched reads={[reads.payslips]}>
      <MyPayslipsPage />
    </Prefetched>
  );
}
