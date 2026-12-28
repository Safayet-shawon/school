import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** What the head of the school decides about fees. */
export default async function FinanceLayout({ children }: { children: ReactNode }) {
  const { Finance } = await getMessages();
  return <MoreMessages messages={{ Finance }}>{children}</MoreMessages>;
}
