import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { Institution } from '@/api/types';
import { pickText } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { Emblem } from '@/platform/tenancy/emblem';
import { LanguageSwitch } from '@/shared/shell/language-switch';

/** The school's own front door: its emblem, its name and its colours, and no menu of the staff. */
export function PublicFrame({
  institution,
  children,
}: {
  institution: Institution;
  children: ReactNode;
}) {
  const locale = useLocale();
  const t = useTranslations('Apply');
  const auth = useTranslations('Auth');
  const common = useTranslations('Common');
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-60 rounded-control bg-white px-4 py-3 font-semibold text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {common('skipToContent')}
      </a>
      <header className="meridian-field on-signature text-white [--sun-x:3.25rem] [--sun-y:50%] sm:[--sun-x:calc(50%-20.5rem)] print:hidden">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-5">
          <Link
            href="/admission"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-control sm:gap-4"
          >
            <span className="grid size-13 shrink-0 place-items-center rounded-full bg-white sm:size-18">
              <Emblem
                emblem={institution.emblem}
                height={48}
                priority
                className="h-8 w-auto sm:h-12"
              />
            </span>
            <span className="min-w-0">
              <span className="block text-body font-semibold text-balance sm:text-heading">
                {pickText(institution.name, locale)}
              </span>
              <span className="block text-caption text-signature-ink max-sm:hidden">
                {pickText(institution.address, locale)}
              </span>
              <span className="sr-only">{t('home')}</span>
            </span>
          </Link>
          <LanguageSwitch className="shrink-0 px-2.5 text-white hover:bg-white/12 hover:text-white" />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6 sm:py-9">
        {children}
      </main>
      <footer className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 pt-2 pb-6 text-label text-ink-muted sm:px-6 print:hidden">
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
        >
          {t('signIn')}
        </Link>
        {institution.whiteLabel ? null : <span className="text-caption">{auth('poweredBy')}</span>}
      </footer>
    </div>
  );
}
