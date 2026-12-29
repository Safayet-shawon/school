'use client';

import { keepPreviousData, useQuery, type QueryKey } from '@tanstack/react-query';
import {
  payrollService as payroll,
  staffService as service,
  type DeviceEventQuery,
  type EmployeeQuery,
  type PayableQuery,
  type PayrollRunQuery,
  type StaffDailyQuery,
  type StaffMonthlyQuery,
  type StaffRequestQuery,
  type StaffTaskQuery,
} from '@/api/services/staff';
import { useQueryKeys } from '@/platform/workspace-context';

export const useStaffKeys = () => useQueryKeys().admin.staff;
type Keys = ReturnType<typeof useStaffKeys>;

/** A list keeps its old answer in sight while the next page or filter is loading. */
const list =
  <Query, Row>(
    key: (keys: Keys, query: Query) => QueryKey,
    read: (query: Query, signal?: AbortSignal) => Promise<Row>,
  ) =>
  (query: Query) => {
    const keys = useStaffKeys();
    return useQuery({
      queryKey: key(keys, query),
      queryFn: ({ signal }) => read(query, signal),
      placeholderData: keepPreviousData,
    });
  };

/** One record. It never shows another person's while it is loading. */
const single =
  <Row>(
    key: (keys: Keys, id: string) => QueryKey,
    read: (id: string, signal?: AbortSignal) => Promise<Row>,
  ) =>
  (id: string) => {
    const keys = useStaffKeys();
    return useQuery({ queryKey: key(keys, id), queryFn: ({ signal }) => read(id, signal) });
  };

const whole =
  <Row>(key: (keys: Keys) => QueryKey, read: (signal?: AbortSignal) => Promise<Row>) =>
  () => {
    const keys = useStaffKeys();
    return useQuery({ queryKey: key(keys), queryFn: ({ signal }) => read(signal) });
  };

export const useHrOverview = whole((keys) => keys.overview, service.overview);
export const useEmployees = list<EmployeeQuery, Awaited<ReturnType<typeof service.employees>>>(
  (keys, query) => keys.employees(query),
  service.employees,
);
export const useEmployee = single((keys, id) => keys.employee(id), service.employee);
export const useSalary = single((keys, id) => keys.salary(id), service.salary);
export const useStaffTasks = list<StaffTaskQuery, Awaited<ReturnType<typeof service.tasks>>>(
  (keys, query) => keys.tasks(query),
  service.tasks,
);
export const useStaffDay = list<StaffDailyQuery, Awaited<ReturnType<typeof service.daily>>>(
  (keys, query) => keys.daily(query),
  service.daily,
);
export const useStaffMonths = list<StaffMonthlyQuery, Awaited<ReturnType<typeof service.monthly>>>(
  (keys, query) => keys.monthly(query),
  service.monthly,
);
export const useCorrections = list<
  StaffRequestQuery,
  Awaited<ReturnType<typeof service.corrections>>
>((keys, query) => keys.corrections(query), service.corrections);
export const useDeviceEvents = list<DeviceEventQuery, Awaited<ReturnType<typeof service.events>>>(
  (keys, query) => keys.events(query),
  service.events,
);
export const useStaffLeaves = list<StaffRequestQuery, Awaited<ReturnType<typeof service.leaves>>>(
  (keys, query) => keys.leaves(query),
  service.leaves,
);
export const useLeaveTypes = whole((keys) => keys.leaveTypes, service.leaveTypes);
export const useStaffPolicy = whole((keys) => keys.policy, service.policy);
export const usePayComponents = whole((keys) => keys.components, service.components);

export const usePayrollRuns = list<PayrollRunQuery, Awaited<ReturnType<typeof payroll.runs>>>(
  (keys, query) => keys.runs(query),
  payroll.runs,
);
export const usePayrollRun = single((keys, id) => keys.run(id), payroll.run);
export const useCandidates = list<
  string | undefined,
  Awaited<ReturnType<typeof payroll.candidates>>
>((keys, month) => keys.candidates(month), payroll.candidates);
export const usePayables = list<PayableQuery, Awaited<ReturnType<typeof payroll.payables>>>(
  (keys, query) => keys.payables(query),
  payroll.payables,
);
export const usePayable = single((keys, id) => keys.payable(id), payroll.payable);

export function useStaffMonth(employeeId: string, month: string) {
  const keys = useStaffKeys();
  return useQuery({
    queryKey: keys.month(employeeId, month),
    queryFn: ({ signal }) => service.month(employeeId, month, signal),
  });
}

export function usePayslipOf(runId: string, employeeId: string) {
  const keys = useStaffKeys();
  return useQuery({
    queryKey: keys.payslip(runId, employeeId),
    queryFn: ({ signal }) => payroll.payslip(runId, employeeId, signal),
  });
}
