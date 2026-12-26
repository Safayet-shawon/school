import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { NewPromotionPage } from '@/sections/school-administration/promotions/new-promotion-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Students.promotion'))('newTitle') };
}

export default async function Page() {
  const session = await requireSession('promotions.manage', { anywhere: true });
  return (
    <Prefetched reads={[adminReads(session).reference]}>
      <NewPromotionPage />
    </Prefetched>
  );
}
