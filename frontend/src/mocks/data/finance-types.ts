import type {
  AccountType,
  BillingPeriodInput,
  ConcessionKind,
  ConcessionScope,
  ExceptionAction,
  ExceptionKind,
  FeeCategoryKind,
  FeeStructureItemInput,
  FeeStructureStatus,
  LedgerSource,
  LocalizedText,
  MoneyKind,
  PaymentChannel,
  PaymentEvent,
  PaymentFailure,
  PaymentMethod,
  PaymentProvider,
  RefundTreatment,
  SettlementLine,
} from '@/api/types';
import type { SentRequestRow } from './types';

export interface FeeCategoryRow {
  id: string;
  version: number;
  name: LocalizedText;
  code: string;
  kind: FeeCategoryKind;
  incomeAccountId: string;
  status: 'active' | 'archived';
}

export interface FeeStructureRow {
  id: string;
  version: number;
  name: LocalizedText;
  yearId: string;
  classId: string;
  campusId: string | null;
  groupId: string | null;
  status: FeeStructureStatus;
  items: FeeStructureItemInput[];
}

export interface InvoiceLineRow {
  id: string;
  categoryId: string;
  amountMinor: number;
  note: string;
}

/** What was asked for, and never what became of it: paid, due and the state are worked out. */
export interface InvoiceRow {
  id: string;
  version: number;
  number: string;
  studentId: string;
  yearId: string;
  period: BillingPeriodInput;
  lines: InvoiceLineRow[];
  issuedOn: string;
  dueOn: string;
  byId: string;
  cancelled: { at: string; byId: string; reason: string } | null;
}

export interface InvoiceBatchRow {
  id: string;
  created: number;
  skipped: number;
  billedMinor: number;
  invoiceIds: string[];
}

/** Lowers one line of an invoice. A reversal marks it and never removes it. */
export interface AdjustmentRow {
  id: string;
  invoiceId: string;
  lineId: string;
  kind: ConcessionKind | 'refund_write_off';
  amountMinor: number;
  concessionId: string | null;
  refundId: string | null;
  reason: string;
  at: string;
  reversedAt: string | null;
}

/** The part of an amount that belongs to one line of one invoice. */
export interface PartRow {
  invoiceId: string;
  lineId: string;
  amountMinor: number;
}

export interface PaymentRow {
  id: string;
  version: number;
  reference: string;
  studentId: string;
  channel: PaymentChannel;
  method: PaymentMethod;
  /** Refunds are records of their own, so "refunded" is worked out. */
  status: 'initiated' | 'pending' | 'confirmed' | 'failed';
  amountMinor: number;
  parts: PartRow[];
  failure: PaymentFailure | null;
  startedAt: string;
  startedById: string;
  confirmedAt: string | null;
  payerName: string;
  note: string;
  transactionId: string | null;
  /** Written once with the confirmation, together with what was still due that moment. */
  receipt: { id: string; number: string; dueAfter: Record<string, number> } | null;
  events: PaymentEvent[];
}

interface Decided {
  requestedById: string;
  requestedAt: string;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string;
}

export interface ConcessionRow extends Decided {
  id: string;
  version: number;
  reference: string;
  kind: ConcessionKind;
  scope: ConcessionScope;
  status: 'requested' | 'approved' | 'rejected' | 'reversed';
  studentId: string;
  invoiceId: string | null;
  categoryId: string | null;
  yearId: string | null;
  amountMinor: number | null;
  percent: number | null;
  reason: string;
}

export interface RefundRow extends Decided {
  id: string;
  version: number;
  reference: string;
  status: 'requested' | 'approved' | 'rejected' | 'paid';
  paymentId: string;
  treatment: RefundTreatment;
  amountMinor: number;
  reason: string;
  paidAt: string | null;
  paidById: string | null;
  parts: PartRow[];
}

export interface ReminderRow {
  id: string;
  studentId: string;
  dueMinor: number;
  overdueMinor: number;
  status: 'queued' | 'sent';
  queuedAt: string;
  queuedById: string;
  sentAt: string | null;
}

export interface LedgerAccountRow {
  id: string;
  code: string;
  name: LocalizedText;
  type: AccountType;
  money: MoneyKind | null;
  system: boolean;
}

export interface PostingLine {
  accountId: string;
  debitMinor: number;
  creditMinor: number;
}

/** Nothing in the code changes or removes one of these after it is written. */
export interface JournalRow {
  id: string;
  number: string;
  on: string;
  at: string;
  source: LedgerSource;
  sourceId: string;
  narration: LocalizedText;
  lines: PostingLine[];
  reversalOfId: string | null;
  byId: string;
}

export interface MoneyEntryRow {
  id: string;
  number: string;
  kind: 'income' | 'expense';
  accountId: string;
  moneyAccountId: string;
  amountMinor: number;
  on: string;
  reference: string;
  party: string;
  note: string;
  journalId: string;
  byId: string;
  at: string;
}

/** What the invented provider knows. The school never writes here, it only asks. */
export interface ProviderTransactionRow {
  id: string;
  provider: PaymentProvider;
  paymentId: string | null;
  paymentReference: string;
  amountMinor: number;
  refundedMinor: number;
  state: 'succeeded' | 'failed';
  at: string;
  settlementId: string | null;
  /** Left out of the next statement, as a provider sometimes does. */
  late: boolean;
  /** Dealt with outside the system, so no statement names it again. */
  closed: boolean;
}

export interface SettlementRow {
  id: string;
  number: string;
  provider: PaymentProvider;
  at: string;
  byId: string;
  lines: SettlementLine[];
  missing: number;
  journalId: string | null;
}

export interface ExceptionRow {
  id: string;
  version: number;
  kind: ExceptionKind;
  provider: PaymentProvider;
  transactionId: string | null;
  paymentId: string | null;
  expectedMinor: number | null;
  receivedMinor: number | null;
  openedAt: string;
  action: ExceptionAction | null;
  note: string;
  resolvedAt: string | null;
  resolvedById: string | null;
}

export interface FinanceData {
  feeCategories: FeeCategoryRow[];
  feeStructures: FeeStructureRow[];
  invoices: InvoiceRow[];
  invoiceBatches: InvoiceBatchRow[];
  adjustments: AdjustmentRow[];
  payments: PaymentRow[];
  concessions: ConcessionRow[];
  refunds: RefundRow[];
  reminders: ReminderRow[];
  ledgerAccounts: LedgerAccountRow[];
  journals: JournalRow[];
  moneyEntries: MoneyEntryRow[];
  providerTransactions: ProviderTransactionRow[];
  /** Events of a provider that were dealt with, so a repeated one does nothing. */
  providerEvents: string[];
  settlements: SettlementRow[];
  financeExceptions: ExceptionRow[];
  /** The last number of every kind of document. They run on without a gap. */
  financeNumbers: Record<string, number>;
  financeRequests: SentRequestRow[];
}
