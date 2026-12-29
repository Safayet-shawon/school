import type {
  DeviceEventQuery,
  EmployeeQuery,
  PayableQuery,
  PayrollRunQuery,
  StaffDailyQuery,
  StaffMonthlyQuery,
  StaffRequestQuery,
  StaffTaskQuery,
} from '@/api/services/staff';
import type { queryFromAddress } from '@/shared/records/first-view';

/** The filters each list keeps in its address. The page and the server read the same ones. */
export const employeeKeys = ['status', 'type', 'category', 'department', 'complete'] as const;
export const taskKeys = ['status', 'kind'] as const;
export const dailyKeys = ['date', 'status', 'department'] as const;
export const monthlyKeys = ['month', 'department'] as const;
export const requestKeys = ['status'] as const;
export const eventKeys = ['status', 'date'] as const;
export const runKeys = ['status'] as const;
export const payableKeys = ['settlement'] as const;

type Address = ReturnType<typeof queryFromAddress> & Record<string, string | number | undefined>;

export const employeeQueryOf = (address: Address) => address as EmployeeQuery;
export const taskQueryOf = (address: Address) => address as StaffTaskQuery;
export const dailyQueryOf = (address: Address) => address as StaffDailyQuery;
export const monthlyQueryOf = (address: Address) => address as StaffMonthlyQuery;
export const requestQueryOf = (address: Address) => address as StaffRequestQuery;
export const eventQueryOf = (address: Address) => address as DeviceEventQuery;
export const runQueryOf = (address: Address) => address as PayrollRunQuery;
export const payableQueryOf = (address: Address) => address as PayableQuery;

/** "2026-10" a number of months later. */
export function moveMonth(month: string, by: number) {
  const [year, number] = month.split('-').map(Number) as [number, number];
  const index = year * 12 + number - 1 + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}
