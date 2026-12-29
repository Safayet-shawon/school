import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { SalariesPage } from '@/sections/finance/salaries-pages';
import { queryFromPage } from '@/shared/records/first-view';
import { payableKeys, payableQueryOf } from '@/shared/staff/query';
import { staffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_salaries') };
}

export default async function SalariesRoute({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = await searchParams;
  const session = await requireSession('payroll.disburse');
  const reads = staffReads(session);
  return (
    <Prefetched reads={[reads.payables(payableQueryOf(queryFromPage(asked, payableKeys)))]}>
      <SalariesPage />
    </Prefetched>
  );
}
