import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { YearsPage } from '@/sections/school-administration/academics/years-page';
import {
  firstRecords,
  termsView,
  yearsView,
} from '@/sections/school-administration/kit/first-view';
import { adminReads, readReference } from '@/sections/school-administration/kit/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_years') };
}

export default async function Page() {
  const session = await requireSession('academics.view');
  const read = adminReads(session);
  const yearId = (await readReference())?.activeYearId ?? undefined;
  return (
    <Prefetched
      reads={[
        read.reference,
        read.records('years', yearsView),
        ...(yearId
          ? [
              read.records('terms', termsView(yearId)),
              read.records('terms', firstRecords({ yearId })),
              read.records('sessions', firstRecords({ yearId })),
            ]
          : []),
      ]}
    >
      <YearsPage />
    </Prefetched>
  );
}
