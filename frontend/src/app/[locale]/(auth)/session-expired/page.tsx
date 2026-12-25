import { Hourglass } from 'lucide-react';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/design-system/components/button';
import { SessionNotice } from '@/shared/auth/session-notice';
import { Link } from '@/i18n/navigation';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Auth'))('expiredTitle') };
}

export default async function SessionExpiredPage() {
  const t = await getTranslations('Auth');
  return (
    <SessionNotice icon={Hourglass} title={t('expiredTitle')} body={t('expiredBody')}>
      <Button asChild size="lg">
        <Link href="/login">{t('signInAgain')}</Link>
      </Button>
    </SessionNotice>
  );
}
