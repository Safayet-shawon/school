import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RecoveryFlow } from '@/shared/auth/recovery-flow';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth'))('recoverTitle') };
}

export default function ForgotPasswordPage() {
  return <RecoveryFlow />;
}
