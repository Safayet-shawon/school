import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ProfilePage } from '@/sections/school-administration/institution/profile-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_profile') };
}

export default async function Page() {
  const session = await requireSession('settings.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.settings]}>
      <ProfilePage />
    </Prefetched>
  );
}
