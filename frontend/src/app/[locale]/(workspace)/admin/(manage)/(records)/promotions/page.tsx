import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { queryFromPage, promotionKeys } from '@/sections/school-administration/kit/first-view';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { PromotionsPage } from '@/sections/school-administration/promotions/promotions-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_promotions') };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [session, address] = await Promise.all([
    requireSession('promotions.manage', { anywhere: true }),
    searchParams,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.promotions(queryFromPage(address, promotionKeys))]}>
      <PromotionsPage />
    </Prefetched>
  );
}
