import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';
import { MoreMessages } from '@/i18n/more-messages';

/**
 * Everybody who works here finds their own duty, leave and payslips at the same place,
 * in whichever workspace they are. Only the words these pages use travel with them.
 */
export default async function MyWorkLayout({ children }: { children: ReactNode }) {
  const { Planning, Admin, Finance, Hr } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status, errors } = Admin;
  return (
    <MoreMessages
      messages={{
        Planning: { routines, schedule },
        Admin: { common, status, errors },
        Finance: { common: Finance.common, simulation: Finance.simulation },
        Hr: {
          common: Hr.common,
          my: Hr.my,
          month: Hr.month,
          dayStatus: Hr.dayStatus,
          dayIssue: Hr.dayIssue,
          requestStatus: Hr.requestStatus,
          request: Hr.request,
          correction: Hr.correction,
          leave: Hr.leave,
          tasks: Hr.tasks,
          taskStatus: Hr.taskStatus,
          history: Hr.history,
          payslip: Hr.payslip,
          payroll: Hr.payroll,
          deduction: Hr.deduction,
          settlement: Hr.settlement,
          errors: Hr.errors,
        },
      }}
    >
      {children}
    </MoreMessages>
  );
}
