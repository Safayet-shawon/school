import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { serverGet } from '@/api/server-client';
import type { Institution } from '@/api/types';
import { demoCookies } from '@/config/demo';
import { env } from '@/config/env';

/** Resolved once per request and shared by every server component. */
export const getInstitution = cache(async (): Promise<Institution> => {
  if (env.apiMode === 'mock') {
    const { findInstitution } = await import('@/mocks/fixtures/institutions');
    return findInstitution((await cookies()).get(demoCookies.tenant)?.value);
  }
  const institution = await serverGet('/institution');
  if (!institution) throw new Error('No institution is configured for this host.');
  return institution;
});
