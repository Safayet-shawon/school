import { createFormatter, useLocale, useTimeZone, type Locale } from 'next-intl';
import { useMemo } from 'react';
import { formatsFor, regionFor } from './formats';

/**
 * Numbers, dates and times the way they are written in Bangladesh: day before
 * month, a 12-hour clock, and Bengali digits in Bangla. Use this rather than
 * next-intl's useFormatter, which would follow US conventions for "en".
 */
export function useFormat() {
  const locale = useLocale();
  // The school chooses its time zone in its preferences.
  const timeZone = useTimeZone();
  return useMemo(
    () =>
      createFormatter({
        // next-intl types this as an app locale; Intl accepts the regional form.
        locale: regionFor(locale) as Locale,
        formats: formatsFor(locale),
        timeZone,
      }),
    [locale, timeZone],
  );
}

/** Codes such as room numbers: digits change with the language, nothing else does. */
export function useDigits() {
  const locale = useLocale();
  return (code: string) =>
    locale === 'bn'
      ? code.replace(/\d/g, (digit) => String.fromCharCode(0x09e6 + Number(digit)))
      : code;
}
