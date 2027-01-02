import type {
  LocalizedText,
  PlatformAllowance,
  PlatformAuditEntry,
  PlatformChange,
  PlatformConfiguration,
  PlatformCurrency,
  PlatformDataRequest,
  PlatformInterval,
  PlatformInvitation,
  PlatformInvoiceLine,
  PlatformLifecycleRequest,
  PlatformMonthValue,
  PlatformOperator,
  PlatformPayment,
  PlatformPermission,
  PlatformPlan,
  PlatformTenantState,
  PlatformTerms,
  PlatformTicket,
  PlatformUsageMonth,
  PlatformIncident,
  PlatformServiceState,
  WorkspaceId,
} from '@/api/types';
import type { SentRequestRow } from '../data/types';

/**
 * What Zerosoft26 keeps. It lies in a file of its own and never in the records of a school, and
 * nothing in it names a student, a guardian or a colleague of a school.
 */
export interface PlatformData {
  version: string;
  created: number;
  tenants: TenantRow[];
  plans: PlanRow[];
  subscriptions: SubscriptionRow[];
  invoices: InvoiceRow[];
  lifecycle: LifecycleRow[];
  dataRequests: DataRequestRow[];
  tickets: TicketRow[];
  services: ServiceRow[];
  incidents: IncidentRow[];
  operators: OperatorRow[];
  audit: AuditRow[];
  requests: SentRequestRow[];
}

export interface TenantRow {
  id: string;
  version: number;
  slug: string;
  name: LocalizedText;
  shortName: LocalizedText;
  address: LocalizedText;
  state: PlatformTenantState;
  /** A school of this demo. Its public record is read from its own settings. */
  hasSite: boolean;
  campuses: LocalizedText[];
  modules: WorkspaceId[];
  configuration: Omit<PlatformConfiguration, 'ownedBySchool' | 'emblem'>;
  createdOn: string;
  trialEndsOn: string | null;
  retentionMonths: number;
  invitation: PlatformInvitation | null;
  /** Month by month, the present one last. A number from the meter, never a register. */
  students: PlatformMonthValue[];
  usage: PlatformUsageMonth[];
}

export type PlanRow = Omit<PlatformPlan, 'tenants'>;

/** What counts until the next renewal, whatever is agreed or changed in the meantime. */
export interface RunningPeriod {
  /** The day periods are counted from, and the number of the present one. */
  anchorOn: string;
  number: number;
  interval: PlatformInterval;
  currency: PlatformCurrency;
  allowance: PlatformAllowance;
  aiOverageMinor: number;
  smsOverageMinor: number;
  ai: number;
  sms: number;
}

export interface SubscriptionRow {
  id: string;
  version: number;
  tenantId: string;
  terms: PlatformTerms;
  startedOn: string;
  running: RunningPeriod;
}

export interface InvoiceRow {
  id: string;
  version: number;
  number: string;
  tenantId: string;
  subscriptionId: string;
  currency: PlatformCurrency;
  issuedOn: string;
  dueOn: string;
  periodStart: string;
  periodEnd: string;
  lines: PlatformInvoiceLine[];
  payments: (Omit<PlatformPayment, 'recordedBy'> & { byId: string })[];
  voidReason: string;
}

interface Decided {
  decidedById: string | null;
  decidedAt: string | null;
  note: string;
}

export type LifecycleRow = Decided &
  Pick<PlatformLifecycleRequest, 'id' | 'version' | 'from' | 'to' | 'reason' | 'status'> & {
    tenantId: string;
    requestedById: string;
    requestedAt: string;
  };

export type DataRequestRow = Decided &
  Pick<
    PlatformDataRequest,
    | 'id'
    | 'version'
    | 'number'
    | 'kind'
    | 'requester'
    | 'reason'
    | 'retentionMonths'
    | 'status'
    | 'outcome'
  > & { tenantId: string; loggedById: string; loggedAt: string };

export type TicketRow = Omit<PlatformTicket, 'tenant' | 'assignee'> & {
  tenantId: string;
  assigneeId: string | null;
  description: LocalizedText;
  contact: LocalizedText;
  history: {
    id: string;
    at: string;
    byId: string | null;
    changes: PlatformChange[];
    note: LocalizedText;
  }[];
};

export interface ServiceRow {
  id: string;
  name: LocalizedText;
  latencyMs: number;
  /** The days before today. Today follows from the incidents that are open. */
  days: PlatformServiceState[];
}

export type IncidentRow = Omit<PlatformIncident, 'services' | 'updates'> & {
  serviceIds: string[];
  updates: (Omit<PlatformIncident['updates'][number], 'by'> & { byId: string })[];
};

export type OperatorRow = Omit<PlatformOperator, 'tenants' | 'locked' | 'permissions'> & {
  permissions: PlatformPermission[];
  tenantIds: string[] | null;
};

export type AuditRow = Omit<PlatformAuditEntry, 'operator' | 'tenant'> & {
  operatorId: string;
  tenantId: string | null;
};
