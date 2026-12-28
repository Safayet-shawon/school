import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { PurchaseReturnsPage } from '@/sections/inventory/deliveries-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_inventory_approvals') };
}

export default async function PurchaseReturnsRoute() {
  await requireSession('procurement.approve');
  return <PurchaseReturnsPage />;
}
