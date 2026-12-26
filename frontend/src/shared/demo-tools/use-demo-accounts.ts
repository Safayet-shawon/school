'use client';

import { useQuery } from '@tanstack/react-query';
import type { DemoAccount } from '@/config/demo-accounts';

export async function demoAccountsAt(school?: string): Promise<DemoAccount[]> {
  const query = school ? `?school=${encodeURIComponent(school)}` : '';
  const response = await fetch(`/api/demo/accounts${query}`);
  if (!response.ok) throw new Error(response.statusText);
  return (await response.json()) as DemoAccount[];
}

export const useDemoAccounts = () =>
  useQuery({ queryKey: ['demo-accounts'], queryFn: () => demoAccountsAt(), staleTime: 0 }).data ??
  [];
