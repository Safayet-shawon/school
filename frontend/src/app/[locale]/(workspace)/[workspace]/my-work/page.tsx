import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireModule, requireSession } from '@/platform/session/server';
import { MyWorkPage } from '@/shared/my-work/home-page';
import { ownStaffReads } from '@/shared/staff/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_my_work') };
}

export default async function MyWorkRoute() {
  await requireModule('hr');
  const session = await requireSession('staff.self', { anywhere: true });
  const reads = ownStaffReads(session);
  return (
    <Prefetched reads={[reads.home]}>
      <MyWorkPage />
    </Prefetched>
  );
}
