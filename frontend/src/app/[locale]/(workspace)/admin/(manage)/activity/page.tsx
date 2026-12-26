import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ActivityPage } from '@/sections/school-administration/activity/activity-page';
import { firstPage } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_activity') };
}

interface PageProps {
  searchParams: Promise<{ record?: string | string[] }>;
}

export default async function Page({ searchParams }: PageProps) {
  const [session, { record }] = await Promise.all([requireSession('audit.view'), searchParams]);
  const read = adminReads(session);
  return (
    <Prefetched
      reads={[
        read.audit(firstPage({ resourceId: typeof record === 'string' ? record : undefined })),
      ]}
    >
      <ActivityPage />
    </Prefetched>
  );
}
