import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/** The payroll that waits for a decision. Its problem words stay out of the pages next to it. */
export default async function PayrollLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Finance, Hr } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status, errors } = Admin;
  return (
    <MoreMessages
      messages={{
        Planning: { routines, schedule },
        Admin: { common, status, errors },
        Finance: { common: Finance.common, simulation: Finance.simulation },
        Hr,
      }}
    >
      {children}
    </MoreMessages>
  );
}
