import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** Cases, meetings and reports. The names of days and weeks come from the planning words. */
export default async function DisciplineLayout({ children }: { children: ReactNode }) {
  const { Planning, Discipline } = await getMessages();
  const { routines, schedule } = Planning;
  return (
    <MoreMessages messages={{ Planning: { routines, schedule }, Discipline }}>
      {children}
    </MoreMessages>
  );
}
