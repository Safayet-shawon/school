import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** Only the words a family needs. Nothing about the tools behind a report reaches these pages. */
export default async function SchoolReportsLayout({ children }: { children: ReactNode }) {
  const { family, reportPart, noValue } = (await getMessages()).Ai;
  return <MoreMessages messages={{ Ai: { family, noValue, reportPart } }}>{children}</MoreMessages>;
}
