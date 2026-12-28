import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type {
  ConcessionQuery,
  DuesQuery,
  EntryQuery,
  ExceptionQuery,
  FinanceScope,
  InvoiceQuery,
  PaymentQuery,
  RefundQuery,
} from '@/api/services/finance';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/** What the server can prepare for the pages about money. */
export function financeReads(session: Session) {
  const context = queryKeys(cacheContext(session));
  const keys = context.admin.finance;
  const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey,
    queryFn,
  });
  return {
    options: read(keys.options, () => serverGet('/finance/options')),
    categories: read(keys.categories, () => serverGet('/finance/categories')),
    accounts: read(keys.accounts, () => serverGet('/finance/accounts')),
    overview: (query: FinanceScope) =>
      read(keys.overview(query), () => serverGet('/finance/overview', { query })),
    invoices: (query: InvoiceQuery) =>
      read(keys.invoices(query), () => serverGet('/finance/invoices', { query })),
    invoice: (invoiceId: string) =>
      read(keys.invoice(invoiceId), () =>
        serverGet('/finance/invoices/{invoiceId}', { path: { invoiceId } }),
      ),
    student: (studentId: string) =>
      read(keys.student(studentId), () =>
        serverGet('/finance/students/{studentId}', { path: { studentId } }),
      ),
    payments: (query: PaymentQuery) =>
      read(keys.payments(query), () => serverGet('/finance/payments', { query })),
    payment: (paymentId: string) =>
      read(keys.payment(paymentId), () =>
        serverGet('/finance/payments/{paymentId}', { path: { paymentId } }),
      ),
    receipt: (receiptId: string) =>
      read(keys.receipt(receiptId), () =>
        serverGet('/finance/receipts/{receiptId}', { path: { receiptId } }),
      ),
    dues: (query: DuesQuery) => read(keys.dues(query), () => serverGet('/finance/dues', { query })),
    concessions: (query: ConcessionQuery) =>
      read(keys.concessions(query), () => serverGet('/finance/concessions', { query })),
    refunds: (query: RefundQuery) =>
      read(keys.refunds(query), () => serverGet('/finance/refunds', { query })),
    entries: (query: EntryQuery) =>
      read(keys.entries(query), () => serverGet('/finance/entries', { query })),
    exceptions: (query: ExceptionQuery) =>
      read(keys.exceptions(query), () => serverGet('/finance/exceptions', { query })),
    daily: read(keys.daily(undefined), () => serverGet('/finance/reports/daily')),
    ownFees: read(context.own.fees, () => serverGet('/me/fees')),
    childFees: (studentId: string) =>
      read(context.own.childFees(studentId), () =>
        serverGet('/me/children/{studentId}/fees', { path: { studentId } }),
      ),
  };
}
