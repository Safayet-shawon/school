import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DashboardPage } from '@/sections/school-administration/dashboard/dashboard-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Dashboard'))('title') };
}

export default function AdminOverviewPage() {
  return <DashboardPage />;
}
