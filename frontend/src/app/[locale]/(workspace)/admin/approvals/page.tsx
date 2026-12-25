import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ApprovalsPage } from '@/sections/school-administration/approvals/approvals-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Approvals'))('title') };
}

export default function AdminApprovalsPage() {
  return <ApprovalsPage />;
}
