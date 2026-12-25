'use client';

import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/design-system/components/button';
import { StateMessage } from '@/design-system/components/states';

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations('States');
  const common = useTranslations('Common');
  return (
    <main className="grid min-h-dvh place-items-center">
      <StateMessage
        role="alert"
        tone="danger"
        icon={TriangleAlert}
        title={t('crashTitle')}
        description={t('crashBody')}
        action={<Button onClick={reset}>{common('retry')}</Button>}
      />
    </main>
  );
}
