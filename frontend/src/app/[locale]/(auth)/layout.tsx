import type { ReactNode } from 'react';
import { AuthFrame } from '@/shared/auth/auth-frame';
import { ForgetRecords } from '@/shared/auth/forget-records';
import { getInstitution } from '@/platform/tenancy/server';

export default async function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <AuthFrame institution={await getInstitution()}>
      <ForgetRecords />
      {children}
    </AuthFrame>
  );
}
