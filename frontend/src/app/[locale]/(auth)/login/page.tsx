import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { getInstitution } from '@/platform/tenancy/server';
import { LoginForm } from '@/shared/auth/login-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth'))('signInTitle') };
}

export default async function LoginPage() {
  return <LoginForm enabledWorkspaces={(await getInstitution()).enabledWorkspaces} />;
}
