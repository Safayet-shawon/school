import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { redirect } from '@/i18n/navigation';
import { canEverywhere } from '@/platform/access/permissions';
import { requireSession } from '@/platform/session/server';
import { InventoryHome } from '@/sections/inventory/home-page';
import { inventoryReads } from '@/sections/inventory/reads';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_overview') };
}

export default async function InventoryRoute() {
  const session = await requireSession();
  // A cashier works at the counter and has no use for the figures of the stores.
  if (!canEverywhere(session, 'inventory.view') && canEverywhere(session, 'store.sell')) {
    return redirect({ href: '/inventory/sell', locale: await getLocale() });
  }
  await requireSession('inventory.view');
  return (
    <Prefetched reads={[inventoryReads(session).overview]}>
      <InventoryHome />
    </Prefetched>
  );
}
