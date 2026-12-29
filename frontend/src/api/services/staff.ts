import { api } from '../client';
import type {
  EmployeeInput,
  EmploymentStatus,
  EmploymentType,
  HrExportInput,
  LeaveTypeInput,
  LeaveTypeUpdate,
  PayComponentInput,
  PayComponentUpdate,
  PayrollCommand,
  PayrollDecision,
  PayrollLineReview,
  PayrollPayoutInput,
  PayrollReason,
  PayrollRunInput,
  PayrollSettlementStatus,
  PayrollStatus,
  SalaryInput,
  StaffCancellation,
  StaffCorrectionForInput,
  StaffCorrectionInput,
  StaffDayStatus,
  StaffDecision,
  StaffDeviceEventInput,
  StaffEventDecision,
  StaffEventStatus,
  StaffLeaveInput,
  StaffPolicyInput,
  StaffRequestStatus,
  StaffScheduleInput,
  StaffTaskInput,
  StaffTaskKind,
  StaffTaskProgress,
  StaffTaskStatus,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}
interface People extends Paging {
  q?: string;
  department?: string;
}
export interface EmployeeQuery extends People {
  status?: EmploymentStatus;
  type?: EmploymentType;
  category?: 'leadership' | 'teacher' | 'staff';
  complete?: 'yes' | 'no';
}
export interface StaffTaskQuery extends Paging {
  q?: string;
  status?: StaffTaskStatus;
  kind?: StaffTaskKind;
  employeeId?: string;
}
export interface StaffDailyQuery extends People {
  date?: string;
  status?: StaffDayStatus;
}
export interface StaffMonthlyQuery extends People {
  month?: string;
}
export interface StaffRequestQuery extends Paging {
  q?: string;
  status?: StaffRequestStatus;
}
export interface DeviceEventQuery extends Paging {
  q?: string;
  status?: StaffEventStatus;
  date?: string;
}
export interface PayrollRunQuery extends Paging {
  status?: PayrollStatus;
}
export interface PayableQuery extends Paging {
  settlement?: PayrollSettlementStatus;
}

const person = (employeeId: string) => ({ path: { employeeId } });
const run = (runId: string) => ({ path: { runId } });

/** The office of human resources. The API decides every rule; this only names the requests. */
export const staffService = {
  overview: (signal?: AbortSignal) => api.get('/hr/overview', { signal }),
  employees: (query: EmployeeQuery, signal?: AbortSignal) =>
    api.get('/hr/employees', { query, signal }),
  employee: (id: string, signal?: AbortSignal) =>
    api.get('/hr/employees/{employeeId}', { ...person(id), signal }),
  changeEmployee: (id: string, body: EmployeeInput) =>
    api.put('/hr/employees/{employeeId}', { ...person(id), body }),
  setSchedule: (id: string, body: StaffScheduleInput) =>
    api.post('/hr/employees/{employeeId}/schedules', { ...person(id), body }),
  month: (id: string, month: string, signal?: AbortSignal) =>
    api.get('/hr/employees/{employeeId}/attendance', { ...person(id), query: { month }, signal }),
  salary: (id: string, signal?: AbortSignal) =>
    api.get('/hr/employees/{employeeId}/salary', { ...person(id), signal }),
  setSalary: (id: string, body: SalaryInput) =>
    api.post('/hr/employees/{employeeId}/salary', { ...person(id), body }),

  tasks: (query: StaffTaskQuery, signal?: AbortSignal) => api.get('/hr/tasks', { query, signal }),
  assign: (body: StaffTaskInput) => api.post('/hr/tasks', { body }),
  moveTask: (taskId: string, body: StaffTaskProgress) =>
    api.post('/hr/tasks/{taskId}/status', { path: { taskId }, body }),

  daily: (query: StaffDailyQuery, signal?: AbortSignal) =>
    api.get('/hr/attendance/daily', { query, signal }),
  monthly: (query: StaffMonthlyQuery, signal?: AbortSignal) =>
    api.get('/hr/attendance/monthly', { query, signal }),
  corrections: (query: StaffRequestQuery, signal?: AbortSignal) =>
    api.get('/hr/attendance/corrections', { query, signal }),
  correctFor: (body: StaffCorrectionForInput) => api.post('/hr/attendance/corrections', { body }),
  decideCorrection: (correctionId: string, body: StaffDecision) =>
    api.post('/hr/attendance/corrections/{correctionId}/decision', {
      path: { correctionId },
      body,
    }),
  events: (query: DeviceEventQuery, signal?: AbortSignal) =>
    api.get('/hr/attendance/events', { query, signal }),
  simulate: (body: StaffDeviceEventInput) => api.post('/hr/attendance/events', { body }),
  decideEvent: (eventId: string, body: StaffEventDecision) =>
    api.post('/hr/attendance/events/{eventId}/decision', { path: { eventId }, body }),

  leaves: (query: StaffRequestQuery, signal?: AbortSignal) =>
    api.get('/hr/leave/requests', { query, signal }),
  decideLeave: (leaveId: string, body: StaffDecision) =>
    api.post('/hr/leave/requests/{leaveId}/decision', { path: { leaveId }, body }),
  leaveTypes: (signal?: AbortSignal) => api.get('/hr/leave/types', { signal }),
  addLeaveType: (body: LeaveTypeInput) => api.post('/hr/leave/types', { body }),
  changeLeaveType: (typeId: string, body: LeaveTypeUpdate) =>
    api.put('/hr/leave/types/{typeId}', { path: { typeId }, body }),
  policy: (signal?: AbortSignal) => api.get('/hr/policy', { signal }),
  setPolicy: (body: StaffPolicyInput) => api.post('/hr/policy', { body }),
  components: (signal?: AbortSignal) => api.get('/hr/pay-components', { signal }),
  addComponent: (body: PayComponentInput) => api.post('/hr/pay-components', { body }),
  changeComponent: (componentId: string, body: PayComponentUpdate) =>
    api.put('/hr/pay-components/{componentId}', { path: { componentId }, body }),
  exportReport: (body: HrExportInput) => api.post('/hr/exports', { body }),
};

export const payrollService = {
  runs: (query: PayrollRunQuery, signal?: AbortSignal) =>
    api.get('/payroll/runs', { query, signal }),
  run: (id: string, signal?: AbortSignal) =>
    api.get('/payroll/runs/{runId}', { ...run(id), signal }),
  candidates: (month: string | undefined, signal?: AbortSignal) =>
    api.get('/payroll/candidates', { query: month ? { month } : {}, signal }),
  start: (body: PayrollRunInput) => api.post('/payroll/runs', { body }),
  refresh: (id: string, body: PayrollCommand) =>
    api.post('/payroll/runs/{runId}/refresh', { ...run(id), body }),
  review: (runId: string, employeeId: string, body: PayrollLineReview) =>
    api.put('/payroll/runs/{runId}/lines/{employeeId}', { path: { runId, employeeId }, body }),
  submit: (id: string, body: PayrollCommand) =>
    api.post('/payroll/runs/{runId}/submission', { ...run(id), body }),
  decide: (id: string, body: PayrollDecision) =>
    api.post('/payroll/runs/{runId}/decision', { ...run(id), body }),
  publish: (id: string, body: PayrollCommand) =>
    api.post('/payroll/runs/{runId}/publication', { ...run(id), body }),
  cancel: (id: string, body: PayrollReason) =>
    api.post('/payroll/runs/{runId}/cancellation', { ...run(id), body }),
  reverse: (id: string, body: PayrollReason) =>
    api.post('/payroll/runs/{runId}/reversal', { ...run(id), body }),
  payslip: (runId: string, employeeId: string, signal?: AbortSignal) =>
    api.get('/payroll/runs/{runId}/payslips/{employeeId}', {
      path: { runId, employeeId },
      signal,
    }),
  payables: (query: PayableQuery, signal?: AbortSignal) =>
    api.get('/payroll/payables', { query, signal }),
  payable: (id: string, signal?: AbortSignal) =>
    api.get('/payroll/payables/{runId}', { ...run(id), signal }),
  settle: (id: string, body: PayrollPayoutInput) =>
    api.post('/payroll/payables/{runId}/settlements', { ...run(id), body }),
  reverseSettlement: (settlementId: string, body: PayrollReason) =>
    api.post('/payroll/settlements/{settlementId}/reversal', { path: { settlementId }, body }),
};

/** What somebody who works here reads and does about themselves. No request names a person. */
export const myStaffService = {
  home: (signal?: AbortSignal) => api.get('/me/staff', { signal }),
  month: (month: string, signal?: AbortSignal) =>
    api.get('/me/staff/attendance', { query: { month }, signal }),
  corrections: (signal?: AbortSignal) =>
    api.get('/me/staff/corrections', { query: { page: 1, pageSize: 50 }, signal }),
  correct: (body: StaffCorrectionInput) => api.post('/me/staff/corrections', { body }),
  cancelCorrection: (correctionId: string, body: StaffCancellation) =>
    api.post('/me/staff/corrections/{correctionId}/cancellation', {
      path: { correctionId },
      body,
    }),
  leave: (signal?: AbortSignal) => api.get('/me/staff/leave', { signal }),
  askLeave: (body: StaffLeaveInput) => api.post('/me/staff/leave', { body }),
  cancelLeave: (leaveId: string, body: StaffCancellation) =>
    api.post('/me/staff/leave/{leaveId}/cancellation', { path: { leaveId }, body }),
  tasks: (signal?: AbortSignal) =>
    api.get('/me/staff/tasks', { query: { page: 1, pageSize: 50 }, signal }),
  moveTask: (taskId: string, body: StaffTaskProgress) =>
    api.post('/me/staff/tasks/{taskId}/status', { path: { taskId }, body }),
  payslips: (signal?: AbortSignal) => api.get('/me/staff/payslips', { signal }),
  payslip: (id: string, signal?: AbortSignal) =>
    api.get('/me/staff/payslips/{runId}', { ...run(id), signal }),
};
