import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { PayslipPage } from '@/shared/staff/payslip-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Hr.payslip'))('title') };
}

export default async function LeadershipPayslipRoute({
  params,
}: {
  params: Promise<{ runId: string; employeeId: string }>;
}) {
  const { runId, employeeId } = await params;
  await requireSession('payroll.approve');
  return <PayslipPage runId={runId} employeeId={employeeId} />;
}
