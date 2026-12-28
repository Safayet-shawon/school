import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** Phase 13 builds the dashboard. Until then this holds the cases and marks that wait for a decision. */
export default async function LeadershipLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Discipline, Examinations, Finance } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status, errors } = Admin;
  return (
    <WorkspaceLayout slug="leadership">
      <MoreMessages
        messages={{
          Planning: { routines, schedule },
          Admin: { common, status, errors },
          Discipline,
          Examinations,
          Finance,
        }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
