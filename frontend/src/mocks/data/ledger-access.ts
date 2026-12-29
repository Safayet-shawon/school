import type { Permission, Session } from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import type { Dataset } from './types';

/** Any of these is work with payrolls. Seeing the books of the school is not. */
const payrollWork: readonly Permission[] = [
  'payroll.prepare',
  'payroll.approve',
  'payroll.disburse',
];

export const seesPayroll = (session: Session) =>
  payrollWork.some((permission) => canEverywhere(session, permission));

export interface Books {
  data: Dataset;
  payrollIncluded: boolean;
}

/**
 * The ledger as this person may read it. A payroll can be about one person, and then its entry
 * is that person's pay. Leaving out only the amounts of the entry would not help: a balance or
 * a total that still counts it gives the amount away to anybody who subtracts. So without a
 * payroll permission the entries are gone from everything that is counted. Each of them is
 * balanced, which keeps what remains in balance, and every answer says that payroll is missing.
 *
 * For reading only. Whether an account holds enough money is always asked of the whole ledger.
 */
export function booksFor(session: Session, data: Dataset): Books {
  if (seesPayroll(session)) return { data, payrollIncluded: true };
  const ids = new Set(data.journals.filter((row) => row.source === 'payroll').map(({ id }) => id));
  const journals = data.journals.filter(
    (row) => !ids.has(row.id) && !(row.reversalOfId && ids.has(row.reversalOfId)),
  );
  // Laid over the records and not copied from them: a list is only read when somebody needs it.
  const books = Object.create(data, { journals: { value: journals } }) as Dataset;
  return { data: books, payrollIncluded: false };
}
