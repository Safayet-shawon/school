import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { CollectPage } from '@/sections/finance/collect-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_finance_collect') };
}

export default async function CollectRoute({
  searchParams,
}: {
  searchParams: Promise<{ studentId?: string }>;
}) {
  const { studentId } = await searchParams;
  await requireSession('finance.collect');
  return <CollectPage studentId={studentId} />;
}
