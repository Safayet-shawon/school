import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** Everything a teacher works with. The shell brings the menu and checks who may be here. */
export default async function TeacherLayout({ children }: { children: ReactNode }) {
  const { Planning, Teaching, Discipline, Examinations, Admin } = await getMessages();
  // The shared parts of a record screen find their words here. The rest stays behind.
  const { common, status, errors } = Admin;
  return (
    <WorkspaceLayout slug="teacher">
      <MoreMessages
        messages={{
          Planning,
          Teaching,
          Discipline,
          Examinations,
          Admin: { common, status, errors },
        }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
