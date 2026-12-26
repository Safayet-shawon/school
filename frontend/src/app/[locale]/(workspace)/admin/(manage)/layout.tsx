import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AdminMessages } from '@/sections/school-administration/kit/admin-messages';

/** Everything that sets the school up. The overview does not carry the weight of these pages. */
export default async function ManageLayout({ children }: { children: ReactNode }) {
  const { Admin } = await getMessages();
  return <AdminMessages messages={Admin}>{children}</AdminMessages>;
}
