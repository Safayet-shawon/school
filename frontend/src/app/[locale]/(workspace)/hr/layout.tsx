import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** The workspace of the HR office: people, their time, and the preparation of payroll. */
export default async function HrLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Finance, Hr } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status, errors, roles } = Admin;
  return (
    <WorkspaceLayout slug="hr">
      <MoreMessages
        messages={{
          Planning: { routines, schedule },
          Admin: { common, status, errors, roles },
          Finance: { common: Finance.common, simulation: Finance.simulation },
          Hr,
        }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
