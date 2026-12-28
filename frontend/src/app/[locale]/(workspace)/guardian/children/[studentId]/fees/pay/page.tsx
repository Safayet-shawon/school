import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { FamilyCheckoutPage } from '@/shared/finance/family-checkout';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.pay'))('title') };
}

export default async function CheckoutPage({ params }: { params: Promise<{ studentId: string }> }) {
  const { studentId } = await params;
  const session = await requireSession();
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.childFees(studentId)]}>
      <FamilyCheckoutPage studentId={studentId} />
    </Prefetched>
  );
}
