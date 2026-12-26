import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { PreferencesPage } from '@/sections/school-administration/institution/preferences-page';
import { adminReads } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_preferences') };
}

export default async function Page() {
  const session = await requireSession('settings.view');
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.settings]}>
      <PreferencesPage />
    </Prefetched>
  );
}
