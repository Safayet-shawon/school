import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { AccountPage } from '@/sections/finance/account-page';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_dues') };
}

export default async function AccountRoute({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.student(studentId)]}>
      <AccountPage studentId={studentId} />
    </Prefetched>
  );
}
