import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { requireModule } from '@/platform/session/server';

/** The words for fees come with the fee pages, so the other pages do not download them. */
export default async function StudentFeesLayout({ children }: { children: ReactNode }) {
  await requireModule('finance');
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
