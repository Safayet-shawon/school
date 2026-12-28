import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** Registers and their reports. The names of days and weeks come from the planning words. */
export default async function AttendanceLayout({ children }: { children: ReactNode }) {
  const { Planning, Teaching } = await getMessages();
  const { routines, schedule } = Planning;
  return (
    <MoreMessages messages={{ Planning: { routines, schedule }, Teaching }}>
      {children}
    </MoreMessages>
  );
}
