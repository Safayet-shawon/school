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

/** The other language by its own name, in the small font that holds just that word. */
export function LanguageName({ lang }: { lang: string }) {
  const t = useTranslations('Shell');
  return (
    <span
      lang={lang}
      className="[font-family:var(--font-latin),var(--font-bangla-word),var(--font-bengali),sans-serif]"
    >
      {t('switchLanguage')}
    </span>
  );
}

export function LanguageSwitch({ className }: { className?: string }) {
  const t = useTranslations('Shell');
  const { next, pending, switchLanguage } = useLanguageSwitch();
  return (
    <Button variant="ghost" className={className} disabled={pending} onClick={switchLanguage}>
      <Languages aria-hidden />
      <LanguageName lang={next} />
      <span className="sr-only">{t('switchLanguageLabel')}</span>
    </Button>
  );
}
