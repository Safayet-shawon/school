import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type {
  DeviceEventQuery,
  EmployeeQuery,
  PayableQuery,
  PayrollRunQuery,
  StaffDailyQuery,
  StaffRequestQuery,
  StaffTaskQuery,
} from '@/api/services/staff';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
  queryKey,
  queryFn,
});

/** What the server can prepare for the pages about staff. */
export function staffReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).admin.staff;
  return {
    overview: read(keys.overview, () => serverGet('/hr/overview')),
    policy: read(keys.policy, () => serverGet('/hr/policy')),
    components: read(keys.components, () => serverGet('/hr/pay-components')),
    leaveTypes: read(keys.leaveTypes, () => serverGet('/hr/leave/types')),
    employees: (query: EmployeeQuery) =>
      read(keys.employees(query), () => serverGet('/hr/employees', { query })),
    employee: (employeeId: string) =>
      read(keys.employee(employeeId), () =>
        serverGet('/hr/employees/{employeeId}', { path: { employeeId } }),
      ),
    tasks: (query: StaffTaskQuery) =>
      read(keys.tasks(query), () => serverGet('/hr/tasks', { query })),
    daily: (query: StaffDailyQuery) =>
      read(keys.daily(query), () => serverGet('/hr/attendance/daily', { query })),
    corrections: (query: StaffRequestQuery) =>
      read(keys.corrections(query), () => serverGet('/hr/attendance/corrections', { query })),
    events: (query: DeviceEventQuery) =>
      read(keys.events(query), () => serverGet('/hr/attendance/events', { query })),
    leaves: (query: StaffRequestQuery) =>
      read(keys.leaves(query), () => serverGet('/hr/leave/requests', { query })),
    runs: (query: PayrollRunQuery) =>
      read(keys.runs(query), () => serverGet('/payroll/runs', { query })),
    run: (runId: string) =>
      read(keys.run(runId), () => serverGet('/payroll/runs/{runId}', { path: { runId } })),
    payables: (query: PayableQuery) =>
      read(keys.payables(query), () => serverGet('/payroll/payables', { query })),
    payable: (runId: string) =>
      read(keys.payable(runId), () => serverGet('/payroll/payables/{runId}', { path: { runId } })),
  };
}

/** And for the pages where somebody reads about their own work. */
export function ownStaffReads(session: Session) {
  const keys = queryKeys(cacheContext(session)).own.staff;
  return {
    home: read(keys.home, () => serverGet('/me/staff')),
    corrections: read(keys.corrections, () =>
      serverGet('/me/staff/corrections', { query: { page: 1, pageSize: 50 } }),
    ),
    leave: read(keys.leave, () => serverGet('/me/staff/leave')),
    tasks: read(keys.tasks, () =>
      serverGet('/me/staff/tasks', { query: { page: 1, pageSize: 50 } }),
    ),
    payslips: read(keys.payslips, () => serverGet('/me/staff/payslips')),
    payslip: (runId: string) =>
      read(keys.payslip(runId), () => serverGet('/me/staff/payslips/{runId}', { path: { runId } })),
  };
}
