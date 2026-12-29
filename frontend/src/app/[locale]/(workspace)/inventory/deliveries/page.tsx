import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/platform/session/server';
import { DeliveriesPage } from '@/sections/inventory/deliveries-page';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_deliveries') };
}

export default async function DeliveriesRoute() {
  await requireSession('procurement.view');
  return <DeliveriesPage />;
}
