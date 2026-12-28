import { api } from '../client';
import type {
  CollectionInput,
  ConcessionInput,
  ConcessionKind,
  ConcessionStatus,
  ExceptionKind,
  ExceptionResolution,
  ExceptionStatus,
  FeeCategoryInput,
  FeeCategoryStatusInput,
  FeeCategoryUpdate,
  FeeStructureInput,
  FeeStructureStatus,
  FeeStructureStatusInput,
  FeeStructureUpdate,
  FinanceCommand,
  FinanceDecision,
  FinanceExportInput,
  FinanceReasonCommand,
  InvoiceBatchInput,
  InvoiceBatchPlan,
  InvoiceInput,
  InvoiceStatus,
  JournalInput,
  JournalReversal,
  LedgerAccountInput,
  LedgerSource,
  MoneyEntryInput,
  OnlinePaymentInput,
  PaymentChannel,
  PaymentHandOver,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
  RefundInput,
  RefundStatus,
  ReminderInput,
  ReminderStatus,
  SettlementInput,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

/** What every figure about fees can be narrowed down to. */
export interface FinanceScope {
  yearId?: string;
  month?: string;
  campusId?: string;
  classId?: string;
  categoryId?: string;
}

export interface InvoiceQuery extends Paging, FinanceScope {
  q?: string;
  status?: InvoiceStatus | 'open';
  studentId?: string;
}
export interface PaymentQuery extends Paging, FinanceScope {
  q?: string;
  status?: PaymentStatus;
  method?: PaymentMethod;
  channel?: PaymentChannel;
  from?: string;
  to?: string;
  studentId?: string;
}
export interface FeeAccountQuery extends Paging {
  q?: string;
}
export interface StructureQuery {
  yearId?: string;
  classId?: string;
  status?: FeeStructureStatus;
}
export interface ConcessionQuery extends Paging {
  status?: ConcessionStatus;
  kind?: ConcessionKind;
  studentId?: string;
}
export interface RefundQuery extends Paging {
  status?: RefundStatus;
  studentId?: string;
}
export interface DuesQuery extends Paging, FinanceScope {
  q?: string;
  overdue?: 'true' | 'false';
}
export interface ReminderQuery extends Paging {
  status?: ReminderStatus;
}
export interface EntryQuery extends Paging {
  q?: string;
  kind?: 'income' | 'expense';
  accountId?: string;
  from?: string;
  to?: string;
}
export interface JournalQuery extends Paging {
  q?: string;
  accountId?: string;
  source?: LedgerSource;
  from?: string;
  to?: string;
}
export interface SettlementQuery extends Paging {
  provider?: PaymentProvider;
}
export interface ExceptionQuery extends Paging {
  status?: ExceptionStatus;
  kind?: ExceptionKind;
}
export interface StatementQuery {
  month?: string;
  yearId?: string;
}
export interface PeriodQuery {
  from?: string;
  to?: string;
}

const payment = (paymentId: string) => ({ path: { paymentId } });
const own = (studentId: string, paymentId: string) => ({ path: { studentId, paymentId } });

/** The accounts of the school. Every rule is decided by the API; this only names the requests. */
export const financeService = {
  overview: (query: FinanceScope, signal?: AbortSignal) =>
    api.get('/finance/overview', { query, signal }),
  options: (signal?: AbortSignal) => api.get('/finance/options', { signal }),

  categories: (signal?: AbortSignal) => api.get('/finance/categories', { signal }),
  addCategory: (body: FeeCategoryInput) => api.post('/finance/categories', { body }),
  changeCategory: (categoryId: string, body: FeeCategoryUpdate) =>
    api.put('/finance/categories/{categoryId}', { path: { categoryId }, body }),
  setCategoryStatus: (categoryId: string, body: FeeCategoryStatusInput) =>
    api.post('/finance/categories/{categoryId}/status', { path: { categoryId }, body }),
  structures: (query: StructureQuery, signal?: AbortSignal) =>
    api.get('/finance/structures', { query, signal }),
  addStructure: (body: FeeStructureInput) => api.post('/finance/structures', { body }),
  changeStructure: (structureId: string, body: FeeStructureUpdate) =>
    api.put('/finance/structures/{structureId}', { path: { structureId }, body }),
  setStructureStatus: (structureId: string, body: FeeStructureStatusInput) =>
    api.post('/finance/structures/{structureId}/status', { path: { structureId }, body }),

  previewBatch: (body: InvoiceBatchPlan) => api.post('/finance/invoice-batches/preview', { body }),
  issueBatch: (body: InvoiceBatchInput) => api.post('/finance/invoice-batches', { body }),
  invoices: (query: InvoiceQuery, signal?: AbortSignal) =>
    api.get('/finance/invoices', { query, signal }),
  invoice: (invoiceId: string, signal?: AbortSignal) =>
    api.get('/finance/invoices/{invoiceId}', { path: { invoiceId }, signal }),
  addInvoice: (body: InvoiceInput) => api.post('/finance/invoices', { body }),
  cancelInvoice: (invoiceId: string, body: FinanceReasonCommand) =>
    api.post('/finance/invoices/{invoiceId}/cancellation', { path: { invoiceId }, body }),

  students: (query: FeeAccountQuery, signal?: AbortSignal) =>
    api.get('/finance/students', { query, signal }),
  student: (studentId: string, signal?: AbortSignal) =>
    api.get('/finance/students/{studentId}', { path: { studentId }, signal }),

  payments: (query: PaymentQuery, signal?: AbortSignal) =>
    api.get('/finance/payments', { query, signal }),
  payment: (id: string, signal?: AbortSignal) =>
    api.get('/finance/payments/{paymentId}', { ...payment(id), signal }),
  collect: (body: CollectionInput) => api.post('/finance/payments', { body }),
  submitPayment: (id: string, body: PaymentHandOver) =>
    api.post('/finance/payments/{paymentId}/submission', { ...payment(id), body }),
  checkPayment: (id: string, body: FinanceCommand) =>
    api.post('/finance/payments/{paymentId}/check', { ...payment(id), body }),
  cancelPayment: (id: string, body: FinanceCommand) =>
    api.post('/finance/payments/{paymentId}/cancellation', { ...payment(id), body }),
  receipt: (receiptId: string, signal?: AbortSignal) =>
    api.get('/finance/receipts/{receiptId}', { path: { receiptId }, signal }),

  concessions: (query: ConcessionQuery, signal?: AbortSignal) =>
    api.get('/finance/concessions', { query, signal }),
  requestConcession: (body: ConcessionInput) => api.post('/finance/concessions', { body }),
  decideConcession: (concessionId: string, body: FinanceDecision) =>
    api.post('/finance/concessions/{concessionId}/decision', { path: { concessionId }, body }),
  reverseConcession: (concessionId: string, body: FinanceReasonCommand) =>
    api.post('/finance/concessions/{concessionId}/reversal', { path: { concessionId }, body }),
  refunds: (query: RefundQuery, signal?: AbortSignal) =>
    api.get('/finance/refunds', { query, signal }),
  requestRefund: (body: RefundInput) => api.post('/finance/refunds', { body }),
  decideRefund: (refundId: string, body: FinanceDecision) =>
    api.post('/finance/refunds/{refundId}/decision', { path: { refundId }, body }),
  payRefund: (refundId: string, body: FinanceCommand) =>
    api.post('/finance/refunds/{refundId}/payout', { path: { refundId }, body }),

  dues: (query: DuesQuery, signal?: AbortSignal) => api.get('/finance/dues', { query, signal }),
  reminders: (query: ReminderQuery, signal?: AbortSignal) =>
    api.get('/finance/reminders', { query, signal }),
  queueReminders: (body: ReminderInput) => api.post('/finance/reminders', { body }),
  sendReminders: (submissionKey: string) =>
    api.post('/finance/reminders/dispatch', { body: { submissionKey } }),

  accounts: (signal?: AbortSignal) => api.get('/finance/accounts', { signal }),
  addAccount: (body: LedgerAccountInput) => api.post('/finance/accounts', { body }),
  entries: (query: EntryQuery, signal?: AbortSignal) =>
    api.get('/finance/entries', { query, signal }),
  addEntry: (body: MoneyEntryInput) => api.post('/finance/entries', { body }),
  journals: (query: JournalQuery, signal?: AbortSignal) =>
    api.get('/finance/journals', { query, signal }),
  addJournal: (body: JournalInput) => api.post('/finance/journals', { body }),
  reverseJournal: (journalId: string, body: JournalReversal) =>
    api.post('/finance/journals/{journalId}/reversal', { path: { journalId }, body }),

  settlements: (query: SettlementQuery, signal?: AbortSignal) =>
    api.get('/finance/settlements', { query, signal }),
  settle: (body: SettlementInput) => api.post('/finance/settlements', { body }),
  exceptions: (query: ExceptionQuery, signal?: AbortSignal) =>
    api.get('/finance/exceptions', { query, signal }),
  resolveException: (exceptionId: string, body: ExceptionResolution) =>
    api.post('/finance/exceptions/{exceptionId}/resolution', { path: { exceptionId }, body }),

  daily: (on: string | undefined, signal?: AbortSignal) =>
    api.get('/finance/reports/daily', { query: on ? { on } : {}, signal }),
  statement: (query: StatementQuery, signal?: AbortSignal) =>
    api.get('/finance/reports/statement', { query, signal }),
  concessionReport: (query: PeriodQuery, signal?: AbortSignal) =>
    api.get('/finance/reports/concessions', { query, signal }),
  exportReport: (body: FinanceExportInput) => api.post('/finance/exports', { body }),
};

/** What a family reads and does. A student reads; a verified guardian may also start a payment. */
export const familyFeesService = {
  student: (signal?: AbortSignal) => api.get('/me/fees', { signal }),
  child: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/children/{studentId}/fees', { path: { studentId }, signal }),
  start: (studentId: string, body: OnlinePaymentInput) =>
    api.post('/me/children/{studentId}/payments', { path: { studentId }, body }),
  payment: (studentId: string, paymentId: string, signal?: AbortSignal) =>
    api.get('/me/children/{studentId}/payments/{paymentId}', {
      ...own(studentId, paymentId),
      signal,
    }),
  submit: (studentId: string, paymentId: string, body: PaymentHandOver) =>
    api.post('/me/children/{studentId}/payments/{paymentId}/submission', {
      ...own(studentId, paymentId),
      body,
    }),
  check: (studentId: string, paymentId: string, body: FinanceCommand) =>
    api.post('/me/children/{studentId}/payments/{paymentId}/check', {
      ...own(studentId, paymentId),
      body,
    }),
  cancel: (studentId: string, paymentId: string, body: FinanceCommand) =>
    api.post('/me/children/{studentId}/payments/{paymentId}/cancellation', {
      ...own(studentId, paymentId),
      body,
    }),
};
