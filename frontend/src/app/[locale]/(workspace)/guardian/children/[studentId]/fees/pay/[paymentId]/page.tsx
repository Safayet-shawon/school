import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { FamilyPaymentPage } from '@/shared/finance/family-checkout';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.pay'))('title') };
}

export default async function ChildPaymentPage({
  params,
}: {
  params: Promise<{ studentId: string; paymentId: string }>;
}) {
  const { studentId, paymentId } = await params;
  await requireSession();
  return <FamilyPaymentPage studentId={studentId} paymentId={paymentId} />;
}
