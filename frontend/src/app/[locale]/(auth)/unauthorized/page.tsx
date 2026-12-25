import { ShieldX } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/design-system/components/button';
import { SessionNotice } from '@/shared/auth/session-notice';
import { SignOutButton } from '@/shared/auth/sign-out-button';
import { Link } from '@/i18n/navigation';
import { homePath } from '@/platform/session/client';
import { getSession } from '@/platform/session/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth'))('unauthorizedTitle') };
}

export default async function UnauthorizedPage() {
  const [t, session] = await Promise.all([getTranslations('Auth'), getSession()]);
  return (
    <SessionNotice icon={ShieldX} title={t('unauthorizedTitle')} body={t('unauthorizedBody')}>
      {session ? (
        <Button asChild size="lg">
          <Link href={homePath(session)}>{t('myWorkspace')}</Link>
        </Button>
      ) : null}
      <SignOutButton>{t('switchAccount')}</SignOutButton>
    </SessionNotice>
  );
}
