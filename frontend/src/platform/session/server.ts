import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { serverGet } from '@/api/server-client';
import type { Session } from '@/api/types';
import { demoCookies } from '@/config/demo';
import { env } from '@/config/env';

export const getSession = cache(async (): Promise<Session | null> => {
  if (env.apiMode === 'mock') {
    const { findSession } = await import('@/mocks/fixtures/accounts');
    return findSession((await cookies()).get(demoCookies.account)?.value);
  }
  return serverGet('/session');
});
