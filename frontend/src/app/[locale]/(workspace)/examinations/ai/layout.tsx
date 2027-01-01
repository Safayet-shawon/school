import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** The words of the AI pages come with these pages, so the others do not download them. */
export default async function AiLayout({ children }: { children: ReactNode }) {
  const { Ai } = await getMessages();
  return <MoreMessages messages={{ Ai }}>{children}</MoreMessages>;
}
