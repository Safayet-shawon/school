import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** What the head of the school decides about stock, purchases and the shop. */
export default async function PurchasingLayout({ children }: { children: ReactNode }) {
  const { Planning, Finance, Inventory } = await getMessages();
  const { routines, schedule } = Planning;
  return (
    <MoreMessages messages={{ Planning: { routines, schedule }, Finance, Inventory }}>
      {children}
    </MoreMessages>
  );
}
