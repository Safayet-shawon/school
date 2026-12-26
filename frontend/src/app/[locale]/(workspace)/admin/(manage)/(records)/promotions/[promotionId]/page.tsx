import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { adminReads } from '@/sections/school-administration/kit/reads';
import { PromotionPage } from '@/sections/school-administration/promotions/promotion-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_promotions') };
}

export default async function Page({ params }: { params: Promise<{ promotionId: string }> }) {
  const [session, { promotionId }] = await Promise.all([
    requireSession('promotions.manage', { anywhere: true }),
    params,
  ]);
  const read = adminReads(session);
  return (
    <Prefetched reads={[read.promotion(promotionId), read.reference]}>
      <PromotionPage promotionId={promotionId} />
    </Prefetched>
  );
}
