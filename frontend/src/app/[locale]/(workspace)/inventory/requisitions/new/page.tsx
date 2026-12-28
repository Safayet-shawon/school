import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { NewRequisitionPage } from '@/sections/inventory/requisition-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_requisitions') };
}

export default async function NewRequisitionRoute({
  searchParams,
}: {
  searchParams: Promise<{ itemId?: string | string[] }>;
}) {
  const { itemId = [] } = await searchParams;
  await requireSession('procurement.request');
  // A low-stock warning brings its goods along, one or several, and each only once.
  return <NewRequisitionPage itemIds={[...new Set([itemId].flat())].slice(0, 20)} />;
}
