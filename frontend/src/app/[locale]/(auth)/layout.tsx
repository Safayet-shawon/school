import type { ReactNode } from 'react';
import { AuthFrame } from '@/shared/auth/auth-frame';
import { getInstitution } from '@/platform/tenancy/server';

export default async function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthFrame institution={await getInstitution()}>{children}</AuthFrame>;
}
