'use client';

import { Languages } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { Button } from '@/design-system/components/button';
import { usePathname, useRouter } from '@/i18n/navigation';

export function useLanguageSwitch() {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const next = locale === 'bn' ? 'en' : 'bn';
  return {
    next,
    pending,
    switchLanguage: () =>
      startTransition(() => router.replace(pathname, { locale: next, scroll: false })),
  } as const;
}

export function LanguageSwitch({ className }: { className?: string }) {
  const t = useTranslations('Shell');
  const { next, pending, switchLanguage } = useLanguageSwitch();
  return (
    <Button variant="ghost" className={className} disabled={pending} onClick={switchLanguage}>
      <Languages aria-hidden />
      <span lang={next}>{t('switchLanguage')}</span>
      <span className="sr-only">{t('switchLanguageLabel')}</span>
    </Button>
  );
}
