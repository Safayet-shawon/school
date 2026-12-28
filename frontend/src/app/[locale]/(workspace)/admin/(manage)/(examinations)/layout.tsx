import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** What the head of the school decides about examinations. The words for printing are shared. */
export default async function ExaminationsLayout({ children }: { children: ReactNode }) {
  const { Planning, Examinations } = await getMessages();
  const { routines, schedule } = Planning;
  return (
    <MoreMessages messages={{ Planning: { routines, schedule }, Examinations }}>
      {children}
    </MoreMessages>
  );
}
