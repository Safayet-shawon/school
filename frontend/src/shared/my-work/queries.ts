'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { myStaffService as service } from '@/api/services/staff';
import { useQueryKeys } from '@/platform/workspace-context';

const useKeys = () => useQueryKeys().own.staff;

export function useMyWork() {
  const keys = useKeys();
  return useQuery({ queryKey: keys.home, queryFn: ({ signal }) => service.home(signal) });
}
export function useMyMonth(month: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.month(month),
    queryFn: ({ signal }) => service.month(month, signal),
  });
}
export function useMyCorrections() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.corrections,
    queryFn: ({ signal }) => service.corrections(signal),
  });
}
export function useMyLeave() {
  const keys = useKeys();
  return useQuery({ queryKey: keys.leave, queryFn: ({ signal }) => service.leave(signal) });
}
export function useMyTasks() {
  const keys = useKeys();
  return useQuery({ queryKey: keys.tasks, queryFn: ({ signal }) => service.tasks(signal) });
}
export function useMyPayslips() {
  const keys = useKeys();
  return useQuery({ queryKey: keys.payslips, queryFn: ({ signal }) => service.payslips(signal) });
}
export function useMyPayslip(runId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.payslip(runId),
    queryFn: ({ signal }) => service.payslip(runId, signal),
  });
}

/** After a change about the own person, everything the portal shows is read again. */
export function useRefreshMine() {
  const client = useQueryClient();
  const { all } = useKeys();
  return useCallback(() => client.invalidateQueries({ queryKey: all }), [client, all]);
}
