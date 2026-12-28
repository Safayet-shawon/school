import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** The pages about linked children, with only the words they use. */
export default async function GuardianLayout({ children }: { children: ReactNode }) {
  const { Records, Own, Portal, Planning, Teaching, Discipline, Examinations, Finance, Admin } =
    await getMessages();
  return (
    <WorkspaceLayout slug="guardian">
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
          // For the summary on the first page. The pages of fees bring the rest.
          Finance: { family: Finance.family },
          Admin: { errors: Admin.errors },
        }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
