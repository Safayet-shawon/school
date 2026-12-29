import type { AttendanceDeductionKind, StaffMonthSummary } from '@/api/types';
import { sumOf } from '@/platform/finance/money';

/** The written example policy. It suggests deductions and never takes one by itself. */
export interface DeductionPolicy {
  /** What a day of base salary is: the base divided by this. */
  unpaidDayDivisor: number;
  /** So many late arrivals count as one day. Null when lateness takes nothing. */
  latesPerDay: number | null;
}

/** Whole days of a monthly base. Half a poisha counts as one, and nothing is ever a fraction. */
export const daysOfBase = (baseMinor: number, days: number, divisor: number) =>
  Math.floor((2 * baseMinor * days + divisor) / (2 * divisor));

export function suggestedDeductions(
  baseMinor: number,
  month: Pick<StaffMonthSummary, 'absentDays' | 'unpaidLeaveDays' | 'lateDays'>,
  { unpaidDayDivisor, latesPerDay }: DeductionPolicy,
): { kind: AttendanceDeductionKind; days: number; divisor: number; amountMinor: number }[] {
  const lates = latesPerDay ? Math.floor(month.lateDays / latesPerDay) : 0;
  return (
    [
      ['absence', month.absentDays],
      ['unpaid_leave', month.unpaidLeaveDays],
      ['late_arrivals', lates],
    ] as const
  )
    .filter(([, days]) => days > 0)
    .map(([kind, days]) => ({
      kind,
      days,
      divisor: unpaidDayDivisor,
      amountMinor: daysOfBase(baseMinor, days, unpaidDayDivisor),
    }));
}

interface Amount {
  amountMinor: number;
}

export interface PayParts {
  baseMinor: number;
  allowances: readonly Amount[];
  /** Kept back for somebody else, such as a provident fund. The school owes it on. */
  withheld: readonly Amount[];
  attendanceDeductions: readonly (Amount & { decision: 'proposed' | 'applied' | 'waived' })[];
  adjustments: readonly (Amount & { kind: 'addition' | 'deduction' })[];
}

/**
 * The sums of one line. Pay that was not earned makes the salary itself smaller, while a
 * withheld amount is still an expense of the school. The ledger needs the two apart.
 */
export function payOf(parts: PayParts) {
  const added = parts.adjustments.filter(({ kind }) => kind === 'addition');
  const taken = parts.adjustments.filter(({ kind }) => kind === 'deduction');
  const applied = parts.attendanceDeductions.filter(({ decision }) => decision === 'applied');
  const amount = (row: Amount) => row.amountMinor;
  const grossMinor = parts.baseMinor + sumOf(parts.allowances, amount) + sumOf(added, amount);
  const notEarnedMinor = sumOf(applied, amount) + sumOf(taken, amount);
  const withheldMinor = sumOf(parts.withheld, amount);
  const deductionMinor = notEarnedMinor + withheldMinor;
  return {
    grossMinor,
    notEarnedMinor,
    withheldMinor,
    deductionMinor,
    /** What the month costs the school: gross without what was not earned. */
    expenseMinor: grossMinor - notEarnedMinor,
    netMinor: grossMinor - deductionMinor,
  };
}

export const settlementOf = (netMinor: number, settledMinor: number) =>
  settledMinor >= netMinor ? 'paid' : settledMinor > 0 ? 'partly_paid' : 'unpaid';
