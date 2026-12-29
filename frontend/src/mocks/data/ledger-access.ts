import type { Permission, Session } from '@/api/types';
import { canEverywhere } from '@/platform/access/permissions';
import { balanceOf } from './ledger';
import type { Dataset } from './types';

/** Any of these is work with payrolls. Seeing the books of the school is not. */
const payrollWork: readonly Permission[] = [
  'payroll.prepare',
  'payroll.approve',
  'payroll.disburse',
];

export const seesPayroll = (session: Session) =>
  payrollWork.some((permission) => canEverywhere(session, permission));

/** What payrolls wrote, and whatever turned it round. */
function payrollEntries(data: Dataset) {
  const own = data.journals.filter((row) => row.source === 'payroll');
  const ids = new Set(own.map(({ id }) => id));
  const turned = data.journals.filter((row) => row.reversalOfId && ids.has(row.reversalOfId));
  return new Set([...own, ...turned]);
}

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
 * For reading only. Whether an account holds enough money is asked of the whole ledger, below.
 */
export function booksFor(session: Session, data: Dataset): Books {
  if (seesPayroll(session)) return { data, payrollIncluded: true };
  const hidden = payrollEntries(data);
  const journals = data.journals.filter((row) => !hidden.has(row));
  // Laid over the records and not copied from them: a list is only read when somebody needs it.
  const books = Object.create(data, { journals: { value: journals } }) as Dataset;
  return { data: books, payrollIncluded: false };
}

/**
 * Whether this person sees less in a money account than is really there or gone. Salaries were
 * paid out of it then, and a refusal for lack of money would tell how much: whoever tries one
 * amount after another finds the real balance.
 */
export const balanceHidden = (session: Session, data: Dataset, accountId: string) =>
  !seesPayroll(session) &&
  [...payrollEntries(data)].some((row) => row.lines.some((line) => line.accountId === accountId));

/**
 * Why this person cannot take this much out of an account. Every way money leaves the school
 * asks here or, for goods, asks `balanceHidden` before the work itself counts the money. A hidden
 * balance gives the same answer for every amount, and somebody who sees all of it has to pay.
 * For everybody else the real balance decides, as before.
 */
export function cannotTake(
  session: Session,
  data: Dataset,
  accountId: string,
  amountMinor: number,
): 'balance_hidden' | 'not_enough_money' | null {
  if (balanceHidden(session, data, accountId)) return 'balance_hidden';
  return amountMinor > balanceOf(data, accountId) ? 'not_enough_money' : null;
}
