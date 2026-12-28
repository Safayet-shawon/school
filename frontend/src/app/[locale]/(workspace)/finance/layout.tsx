import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/**
 * The workspace of the accounts office. It leaves out the problem words of the other modules:
 * "duplicate" or "closed" means something of its own when money is concerned.
 */
export default async function FinanceLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Finance } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status } = Admin;
  return (
    <WorkspaceLayout slug="finance">
      <MoreMessages
        messages={{ Planning: { routines, schedule }, Admin: { common, status }, Finance }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
