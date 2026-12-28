import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { MyTasksPage } from '@/shared/my-work/tasks-page';
import { ownStaffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_my_tasks') };
}

export default async function MyTasksRoute() {
  const session = await requireSession('staff.self', { anywhere: true });
  const reads = ownStaffReads(session);
  return (
    <Prefetched reads={[reads.tasks]}>
      <MyTasksPage />
    </Prefetched>
  );
}
