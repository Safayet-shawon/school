import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { ClassesPage } from '@/sections/teacher/classes/classes-page';
import { teachingReads } from '@/shared/teaching/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_own_classes') };
}

export default async function Page() {
  const session = await requireSession();
  return (
    <Prefetched reads={[teachingReads(session).classes]}>
      <ClassesPage />
    </Prefetched>
  );
}
