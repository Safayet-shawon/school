import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { ReportsPage } from '@/sections/assets/reports-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_asset_reports') };
}

export default async function ReportsRoute() {
  await requireSession('assets.export', { anywhere: true });
  return <ReportsPage />;
}
