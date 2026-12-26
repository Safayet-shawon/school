import { ShieldX } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/design-system/components/button';
import { SessionNotice } from '@/shared/auth/session-notice';
import { SignOutButton } from '@/shared/auth/sign-out-button';
import { Link } from '@/i18n/navigation';
import { homePath } from '@/platform/session/client';
import { workspacesFor } from '@/platform/navigation/workspaces';
import { getInstitution } from '@/platform/tenancy/server';
import { getSession } from '@/platform/session/server';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth'))('unauthorizedTitle') };
}

export default async function UnauthorizedPage() {
  const [t, session, institution] = await Promise.all([
    getTranslations('Auth'),
    getSession(),
    getInstitution(),
  ]);
  const home =
    session && workspacesFor(session, institution)[0] ? homePath(session, institution) : null;
  return (
    <SessionNotice icon={ShieldX} title={t('unauthorizedTitle')} body={t('unauthorizedBody')}>
      {home ? (
        <Button asChild size="lg">
          <Link href={home}>{t('myWorkspace')}</Link>
        </Button>
      ) : null}
      <SignOutButton>{t('switchAccount')}</SignOutButton>
    </SessionNotice>
  );
}
