import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { requireModule } from '@/platform/session/server';

/** Supplier invoices come from the purchases, but the accountant pays them here. */
export default async function PayablesLayout({ children }: { children: ReactNode }) {
  await requireModule('inventory');
  const { Finance, Inventory } = await getMessages();
  return <MoreMessages messages={{ Finance, Inventory }}>{children}</MoreMessages>;
}
