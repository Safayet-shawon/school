import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { DashboardPage } from '@/sections/school-administration/dashboard/dashboard-page';
import { DashboardSkeleton } from '@/sections/school-administration/dashboard/dashboard-skeleton';
import { dashboardReads } from '@/sections/school-administration/dashboard/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Dashboard'))('title') };
}

export default async function AdminOverviewPage() {
  const session = await requireSession('dashboard.view');
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Prefetched reads={dashboardReads(session)}>
        <DashboardPage />
      </Prefetched>
    </Suspense>
  );
}
