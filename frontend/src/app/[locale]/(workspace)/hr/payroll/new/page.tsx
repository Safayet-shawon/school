import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { PayrollStartPage } from '@/sections/hr/payroll-start-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Hr.start'))('title') };
}

export default async function NewPayrollRoute() {
  await requireSession('payroll.prepare');
  return <PayrollStartPage />;
}
