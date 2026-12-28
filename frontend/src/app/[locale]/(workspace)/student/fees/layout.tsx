import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** The words for fees come with the fee pages, so the workspace of Phase 07 stays as it is. */
export default async function StudentFeesLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Finance } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status, errors } = Admin;
  return (
    <MoreMessages
      messages={{
        Planning: { routines, schedule },
        Admin: { common, status, errors },
        Finance,
      }}
    >
      {children}
    </MoreMessages>
  );
}
