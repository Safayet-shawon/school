import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** The student's own pages, with only the words they use. */
export default async function StudentLayout({ children }: { children: ReactNode }) {
  const { Records, Own, Portal, Planning, Teaching, Discipline, Examinations } =
    await getMessages();
  return (
    <WorkspaceLayout slug="student">
      <MoreMessages
        messages={{
          Records,
          Own,
          Portal,
          Planning: {
            routines: Planning.routines,
            schedule: Planning.schedule,
            own: Planning.own,
          },
          Teaching: {
            reports: Teaching.reports,
            status: Teaching.status,
            state: Teaching.state,
          },
          Discipline,
          Examinations: { results: Examinations.results },
        }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
