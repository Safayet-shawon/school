import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PaymentPage } from '@/sections/finance/payment-page';
import { financeReads } from '@/shared/finance/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_payments') };
}

export default async function PaymentRoute({ params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  const session = await requireSession('finance.view');
  const reads = financeReads(session);
  return (
    <Prefetched reads={[reads.payment(paymentId)]}>
      <PaymentPage paymentId={paymentId} />
    </Prefetched>
  );
}
