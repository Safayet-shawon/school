import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { NewInvoicePage } from '@/sections/finance/new-invoice-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Finance.newInvoice'))('title') };
}

export default async function NewInvoiceRoute({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const { studentId } = await searchParams;
  await requireSession('finance.bill');
  return <NewInvoicePage studentId={studentId} />;
}
