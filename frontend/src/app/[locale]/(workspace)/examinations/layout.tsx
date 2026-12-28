import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** The workspace of the examination controller. Teachers and heads have their part in their own. */
export default async function ExaminationsLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Examinations } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status, errors } = Admin;
  return (
    <WorkspaceLayout slug="examinations">
      <MoreMessages
        messages={{
          Planning: { routines, schedule },
          Admin: { common, status, errors },
          Examinations,
        }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
