import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** The same pages serve the heads of the school and the administration. */
const workspaces = ['admin', 'leadership'];

/**
 * The words of these pages. A decision can be refused by any area, so the reasons of all of them
 * come along, but not the rest of their words.
 */
export async function LeadershipWords({
  workspace,
  children,
}: {
  workspace: string;
  children: ReactNode;
}) {
  if (!workspaces.includes(workspace)) notFound();
  const { Admin, Leadership, ...areas } = await getMessages();
  const { common, status, errors, roles } = Admin;
  return (
    <MoreMessages
      messages={{
        Admin: { common, status, errors, roles },
        Leadership,
        Planning: { errors: areas.Planning.errors },
        Teaching: { errors: areas.Teaching.errors },
        Examinations: { errors: areas.Examinations.errors },
        Finance: { errors: areas.Finance.errors },
        Inventory: { errors: areas.Inventory.errors },
        Hr: { errors: areas.Hr.errors },
        Assets: { errors: areas.Assets.errors },
      }}
    >
      {children}
    </MoreMessages>
  );
}
