import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { ApprovalsPage } from '@/sections/school-administration/approvals/approvals-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Approvals'))('title') };
}

export default async function AdminApprovalsPage() {
  await requireSession('approvals.view');
  return <ApprovalsPage />;
}
