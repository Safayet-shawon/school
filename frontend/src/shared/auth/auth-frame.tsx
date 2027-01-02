import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { Institution } from '@/api/types';
import { pickText } from '@/i18n/localized';
import { Emblem } from '@/platform/tenancy/emblem';
import { LanguageSwitch } from '../shell/language-switch';

interface AuthFrameProps {
  institution: Institution;
  children: ReactNode;
}

/**
 * The emblem's own idea at full size: the white disc is its sun, and the light
 * spreads from there across the institution's signature colour.
 */
export function AuthFrame({ institution, children }: AuthFrameProps) {
  const locale = useLocale();
  const t = useTranslations('Auth');
  const otherLocale = locale === 'bn' ? 'en' : 'bn';
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-1">
      <header className="meridian-field on-signature relative overflow-hidden px-5 py-5 text-white [--sun-x:4.25rem] [--sun-y:4.25rem] lg:flex lg:flex-col lg:items-center lg:justify-center lg:p-12 lg:[--sun-x:50%] lg:[--sun-y:calc(50%-5.5rem)]">
        <div className="flex items-center gap-4 lg:flex-col lg:gap-10 lg:text-center">
          <span className="grid size-24 shrink-0 place-items-center rounded-full bg-white lg:size-68">
            <Emblem
              emblem={institution.emblem}
              height={188}
              priority
              className="h-15 w-auto lg:h-47"
            />
          </span>
          <div className="min-w-0 lg:max-w-xl">
            <p className="text-heading font-semibold text-balance lg:text-display lg:tracking-[-0.02em] bn:tracking-normal">
              {pickText(institution.name, locale)}
            </p>
            <p lang={otherLocale} className="mt-2 hidden text-lead text-signature-ink lg:block">
              {pickText(institution.name, otherLocale)}
            </p>
            <p className="mt-0.5 text-label text-signature-ink lg:mt-1 lg:text-body">
              {pickText(institution.address, locale)}
            </p>
          </div>
        </div>
      </header>
      <div className="flex flex-col px-5 pt-4 pb-6 sm:px-10">
        <div className="flex justify-end">
          <LanguageSwitch />
        </div>
        <main
          id="main"
          className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-6"
        >
          {children}
        </main>
        {institution.whiteLabel ? null : (
          <p className="text-center text-caption text-ink-muted">{t('poweredBy')}</p>
        )}
      </div>
    </div>
  );
}
