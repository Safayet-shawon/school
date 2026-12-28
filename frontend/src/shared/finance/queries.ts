'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import {
  familyFeesService as family,
  financeService as service,
  type ConcessionQuery,
  type DuesQuery,
  type EntryQuery,
  type ExceptionQuery,
  type FeeAccountQuery,
  type FinanceScope,
  type InvoiceQuery,
  type JournalQuery,
  type PaymentQuery,
  type PeriodQuery,
  type RefundQuery,
  type ReminderQuery,
  type SettlementQuery,
  type StatementQuery,
  type StructureQuery,
} from '@/api/services/finance';
import { useQueryKeys } from '@/platform/workspace-context';

export const useFinanceKeys = () => useQueryKeys().admin.finance;
const steady = { placeholderData: keepPreviousData } as const;

/** One hook for every list: the key, the request, and the old answer while the next one loads. */
const list =
  <Query, Row>(
    key: (keys: ReturnType<typeof useFinanceKeys>, query: Query) => QueryKey,
    read: (query: Query, signal?: AbortSignal) => Promise<Row>,
  ) =>
  (query: Query) => {
    const keys = useFinanceKeys();
    return useQuery({
      queryKey: key(keys, query),
      queryFn: ({ signal }) => read(query, signal),
      ...steady,
    });
  };

/** The same for one record. It never shows another record while it is loading. */
const single =
  <Row>(
    key: (keys: ReturnType<typeof useFinanceKeys>, id: string) => QueryKey,
    read: (id: string, signal?: AbortSignal) => Promise<Row>,
  ) =>
  (id: string) => {
    const keys = useFinanceKeys();
    return useQuery({ queryKey: key(keys, id), queryFn: ({ signal }) => read(id, signal) });
  };

export const useFinanceOverview = list(
  (keys, query: FinanceScope) => keys.overview(query),
  service.overview,
);
export const useInvoices = list(
  (keys, query: InvoiceQuery) => keys.invoices(query),
  service.invoices,
);
export const useFeeAccounts = list(
  (keys, query: FeeAccountQuery) => keys.students(query),
  service.students,
);
export const useStructures = list(
  (keys, query: StructureQuery) => keys.structures(query),
  service.structures,
);
export const usePayments = list(
  (keys, query: PaymentQuery) => keys.payments(query),
  service.payments,
);
export const useConcessions = list(
  (keys, query: ConcessionQuery) => keys.concessions(query),
  service.concessions,
);
export const useRefunds = list((keys, query: RefundQuery) => keys.refunds(query), service.refunds);
export const useDues = list((keys, query: DuesQuery) => keys.dues(query), service.dues);
export const useReminders = list(
  (keys, query: ReminderQuery) => keys.reminders(query),
  service.reminders,
);
export const useEntries = list((keys, query: EntryQuery) => keys.entries(query), service.entries);
export const useJournals = list(
  (keys, query: JournalQuery) => keys.journals(query),
  service.journals,
);
export const useSettlements = list(
  (keys, query: SettlementQuery) => keys.settlements(query),
  service.settlements,
);
export const useExceptions = list(
  (keys, query: ExceptionQuery) => keys.exceptions(query),
  service.exceptions,
);
export const useDaily = list((keys, on: string | undefined) => keys.daily(on), service.daily);
export const useStatement = list(
  (keys, query: StatementQuery) => keys.statement(query),
  service.statement,
);
export const useConcessionReport = list(
  (keys, query: PeriodQuery) => keys.concessionReport(query),
  service.concessionReport,
);

export const useInvoice = single((keys, id) => keys.invoice(id), service.invoice);
export const useFeeAccount = single((keys, id) => keys.student(id), service.student);
export const usePayment = single((keys, id) => keys.payment(id), service.payment);
export const useReceipt = single((keys, id) => keys.receipt(id), service.receipt);

export function useFinanceOptions() {
  const keys = useFinanceKeys();
  return useQuery({ queryKey: keys.options, queryFn: ({ signal }) => service.options(signal) });
}
export function useFeeCategories() {
  const keys = useFinanceKeys();
  return useQuery({
    queryKey: keys.categories,
    queryFn: ({ signal }) => service.categories(signal),
  });
}
export function useLedgerAccounts() {
  const keys = useFinanceKeys();
  return useQuery({ queryKey: keys.accounts, queryFn: ({ signal }) => service.accounts(signal) });
}

/* -------------------------------------------------------------- Families */

/** Without a student this is the reader's own account, otherwise the one of a linked child. */
export function useFamilyFees(studentId?: string) {
  const { own } = useQueryKeys();
  return useQuery({
    queryKey: studentId ? own.childFees(studentId) : own.fees,
    queryFn: ({ signal }) => (studentId ? family.child(studentId, signal) : family.student(signal)),
  });
}

export function useChildPayment(studentId: string, paymentId: string) {
  const { own } = useQueryKeys();
  return useQuery({
    queryKey: own.childPayment(studentId, paymentId),
    queryFn: ({ signal }) => family.payment(studentId, paymentId, signal),
  });
}

/** One change by a family. Everything about this child's fees is read again afterwards. */
export function useFamilyChange<Value, Result>(
  studentId: string,
  send: (value: Value) => Promise<Result>,
  record?: (result: Result) => QueryKey,
) {
  const client = useQueryClient();
  const keys = useQueryKeys();
  return useMutation({
    mutationFn: send,
    onSuccess: (result) => {
      const kept = record?.(result);
      if (kept) client.setQueryData(kept, result);
      void client.invalidateQueries({ queryKey: keys.own.childFees(studentId) });
      void client.invalidateQueries({ queryKey: keys.notifications });
    },
  });
}
