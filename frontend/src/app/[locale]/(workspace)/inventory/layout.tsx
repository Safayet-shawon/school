import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';
import { WorkspaceLayout } from '@/shared/shell/workspace-layout';

/** The workspace of the stores, the purchases and the shop, with the few words it borrows. */
export default async function InventoryLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Finance, Inventory } = await getMessages();
  const { routines, schedule } = Planning;
  const { common: adminCommon, status } = Admin;
  const { common, method, simulation } = Finance;
  return (
    <WorkspaceLayout slug="inventory">
      <MoreMessages
        messages={{
          Planning: { routines, schedule },
          Admin: { common: adminCommon, status },
          Finance: { common, method, simulation },
          Inventory,
        }}
      >
        {children}
      </MoreMessages>
    </WorkspaceLayout>
  );
}
