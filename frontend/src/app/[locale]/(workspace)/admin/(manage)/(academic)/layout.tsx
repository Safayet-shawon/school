import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** Routines, syllabuses and plans bring their own words. No other page has to carry them. */
export default async function AcademicLayout({ children }: { children: ReactNode }) {
  const { Planning } = await getMessages();
  return <MoreMessages messages={{ Planning }}>{children}</MoreMessages>;
}
