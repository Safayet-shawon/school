import { Compass } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { StateMessage } from '@/design-system/components/states';
import { Link } from '@/i18n/navigation';

export default function NotFound() {
  const t = useTranslations('States');
  return (
    <main className="grid min-h-dvh place-items-center">
      <StateMessage
        icon={Compass}
        title={<span className="text-title">{t('notFoundTitle')}</span>}
        description={t('notFoundBody')}
        action={
          <Button asChild>
            <Link href="/">{t('goHome')}</Link>
          </Button>
        }
      />
    </main>
  );
}
