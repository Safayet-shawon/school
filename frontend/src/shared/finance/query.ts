import type {
  ConcessionQuery,
  DuesQuery,
  EntryQuery,
  ExceptionQuery,
  FinanceScope,
  InvoiceQuery,
  JournalQuery,
  PaymentQuery,
  PeriodQuery,
  RefundQuery,
  ReminderQuery,
  StatementQuery,
} from '@/api/services/finance';
import type { FinanceOptions } from '@/api/types';
import type { queryFromAddress } from '@/shared/records/first-view';

/** The filters of the dashboard. A link to a list takes them along, so both count the same. */
export const scopeKeys = ['yearId', 'month', 'campusId', 'classId', 'categoryId'] as const;
export const invoiceKeys = ['status', ...scopeKeys] as const;
export const paymentKeys = ['status', 'method', 'channel', 'from', 'to', ...scopeKeys] as const;
export const duesKeys = ['overdue', ...scopeKeys] as const;
export const concessionKeys = ['status', 'kind'] as const;
export const refundKeys = ['status'] as const;
export const entryKeys = ['kind', 'accountId', 'from', 'to'] as const;
export const journalKeys = ['source', 'accountId', 'from', 'to'] as const;
export const exceptionKeys = ['status', 'kind'] as const;
export const statementKeys = ['yearId', 'month'] as const;
export const periodKeys = ['from', 'to'] as const;

type Address = ReturnType<typeof queryFromAddress> & Record<string, string | number | undefined>;
type Read = (key: string) => string | null | undefined;

const picked = (read: Read, keys: readonly string[]) =>
  Object.fromEntries(
    keys.map((key) => [key, read(key)] as const).filter((entry) => Boolean(entry[1])),
  );

export const scopeOf = (read: Read) => picked(read, scopeKeys) as FinanceScope;
export const statementOf = (read: Read) => picked(read, statementKeys) as StatementQuery;
export const periodOf = (read: Read) => picked(read, periodKeys) as PeriodQuery;
export const invoiceQueryOf = (address: Address) => address as InvoiceQuery;
export const paymentQueryOf = (address: Address) => address as PaymentQuery;
export const duesQueryOf = (address: Address) => address as DuesQuery;
export const entryQueryOf = (address: Address) => address as EntryQuery;
export const journalQueryOf = (address: Address) => address as JournalQuery;

/** What waits for somebody comes first, unless the address asks for something else. */
export const concessionQueryOf = (address: Address) => address as ConcessionQuery;
export const refundQueryOf = (address: Address) => address as RefundQuery;
export const reminderQueryOf = (address: Address) => address as ReminderQuery;
export const exceptionQueryOf = (address: Address) => address as ExceptionQuery;

/** The address a figure leads to: the list, with the filters the figure was counted with. */
export const drill = (path: string, scope: object, more: Record<string, string> = {}) => {
  const all = Object.entries({ ...scope, ...more }).filter(([, value]) => value);
  return all.length > 0 ? `${path}?${new URLSearchParams(all as [string, string][])}` : path;
};

/** The months of a school year, as "2026-09". */
export function monthsOfYear(year: FinanceOptions['years'][number] | undefined) {
  if (!year) return [];
  const months: string[] = [];
  let [at, month] = year.startsOn.split('-').map(Number) as [number, number, number];
  while (months.length < 24) {
    const text = `${at}-${String(month).padStart(2, '0')}`;
    if (text > year.endsOn.slice(0, 7)) break;
    months.push(text);
    month += 1;
    if (month > 12) [at, month] = [at + 1, 1];
  }
  return months;
}
