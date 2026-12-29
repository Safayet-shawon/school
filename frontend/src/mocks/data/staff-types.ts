import type {
  AttendanceDeductionDecision,
  AttendanceDeductionKind,
  EmployeeContacts,
  EmploymentStatus,
  EmploymentType,
  LocalizedText,
  PayAmount,
  PayComponentKind,
  PayrollIssue,
  PayrollStatus,
  PunchDirection,
  RecordStatus,
  StaffAddedPunch,
  StaffDayResult,
  StaffEventStatus,
  StaffHistoryLine,
  StaffMonthSummary,
  StaffRef,
  StaffRequestStatus,
  StaffShiftDay,
  StaffTaskKind,
  StaffTaskStatus,
} from '@/api/types';

export type HistoryRow = Omit<StaffHistoryLine, 'by'> & { byId: string };

/**
 * What HR adds to somebody who is already a member of the school. Name, ID, title and department
 * stay with the membership and are never copied here.
 */
export interface EmploymentRow {
  memberId: string;
  version: number;
  type: EmploymentType | null;
  status: EmploymentStatus | null;
  joinedOn: string | null;
  endedOn: string | null;
  contacts: EmployeeContacts;
  history: HistoryRow[];
}

export interface StaffScheduleRow {
  id: string;
  memberId: string;
  from: string;
  days: StaffShiftDay[];
  note: string;
  byId: string;
  at: string;
}

export interface StaffTaskRow {
  id: string;
  version: number;
  memberId: string;
  kind: StaffTaskKind;
  title: LocalizedText;
  details: string;
  from: string;
  until: string | null;
  status: StaffTaskStatus;
  byId: string;
  at: string;
  history: HistoryRow[];
}

/** One delivery of one event, exactly as it came. Only the last four fields ever change. */
export interface StaffEventRow {
  id: string;
  eventId: string;
  schoolRef: string;
  deviceId: string;
  employeeRef: string;
  at: string;
  sentAt: string;
  direction: PunchDirection | null;
  receivedAt: string;
  outOfOrder: boolean;
  differenceMinutes: number | null;
  version: number;
  status: StaffEventStatus;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string;
}

interface AskedRow {
  id: string;
  version: number;
  memberId: string;
  reason: string;
  status: StaffRequestStatus;
  requestedById: string;
  requestedAt: string;
  decidedById: string | null;
  decidedAt: string | null;
  decisionNote: string;
}

export interface StaffCorrectionRow extends AskedRow {
  date: string;
  additions: StaffAddedPunch[];
  ignored: string[];
  before: StaffDayResult;
  after: StaffDayResult;
}

export interface LeaveTypeRow {
  id: string;
  version: number;
  name: LocalizedText;
  paid: boolean;
  yearlyDays: number | null;
  status: RecordStatus;
}

export interface StaffLeaveRow extends AskedRow {
  typeId: string;
  /** As they were when it was asked for, so a changed kind of leave never rewrites it. */
  paid: boolean;
  from: string;
  to: string;
  days: number;
}

export interface StaffPolicyRow {
  id: string;
  from: string;
  graceMinutes: number;
  clockDifferenceMinutes: number;
  correctionDays: number;
  unpaidDayDivisor: number;
  latesPerDay: number | null;
  reason: string;
  byId: string;
  at: string;
}

export interface PayComponentRow {
  id: string;
  version: number;
  name: LocalizedText;
  kind: PayComponentKind;
  status: RecordStatus;
}

/** Only ever added. The last one written for a month or an earlier month is in force. */
export interface SalaryRow {
  id: string;
  memberId: string;
  month: string;
  baseMinor: number;
  lines: { componentId: string; amountMinor: number }[];
  reason: string;
  byId: string;
  at: string;
}

export interface PayrollLineRow {
  memberId: string;
  employee: StaffRef;
  baseMinor: number;
  allowances: PayAmount[];
  withheld: PayAmount[];
  attendanceDeductions: {
    kind: AttendanceDeductionKind;
    days: number;
    divisor: number;
    amountMinor: number;
    decision: AttendanceDeductionDecision;
    reason: string;
    decidedById: string | null;
  }[];
  adjustments: {
    kind: 'addition' | 'deduction';
    amountMinor: number;
    reason: string;
    byId: string;
    at: string;
  }[];
  attendance: StaffMonthSummary;
}

export interface PayrollRunRow {
  id: string;
  version: number;
  reference: string;
  month: string;
  status: PayrollStatus;
  lines: PayrollLineRow[];
  /** Everybody who worked on it. None of them may approve it or pay it out. */
  contributorIds: string[];
  preparedById: string;
  preparedAt: string;
  approvedById: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  /** What was approved, kept word for word. Nothing reads the draft lines after that. */
  snapshots: {
    revision: number;
    at: string;
    lines: (PayrollLineRow & { issues: PayrollIssue[] })[];
  }[];
  journalId: string | null;
  history: HistoryRow[];
}

export interface PayrollPayoutRow {
  id: string;
  version: number;
  number: string;
  runId: string;
  on: string;
  moneyAccountId: string;
  reference: string;
  lines: { memberId: string; amountMinor: number }[];
  byId: string;
  at: string;
  journalId: string;
  reversedById: string | null;
  reversedAt: string | null;
  reversalReason: string;
}

/** Everything Phase 10 adds. It points at members and at the ledger and repeats neither. */
export interface StaffData {
  employments: EmploymentRow[];
  staffSchedules: StaffScheduleRow[];
  staffTasks: StaffTaskRow[];
  staffEvents: StaffEventRow[];
  staffCorrections: StaffCorrectionRow[];
  leaveTypes: LeaveTypeRow[];
  staffLeaves: StaffLeaveRow[];
  staffPolicies: StaffPolicyRow[];
  payComponents: PayComponentRow[];
  salaries: SalaryRow[];
  payrollRuns: PayrollRunRow[];
  payrollPayouts: PayrollPayoutRow[];
}
