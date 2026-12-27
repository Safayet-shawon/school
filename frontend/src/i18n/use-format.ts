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
  return useMemo(() => {
    const all = createFormatter({
      // next-intl types this as an app locale; Intl accepts the regional form.
      locale: regionFor(locale) as Locale,
      formats: formatsFor(locale),
      timeZone,
    });
    // A browser takes long to prepare its number rules for the first time, on a slow phone
    // more than a tenth of a second. A plain count below a thousand has no rules to follow.
    const number = ((value: number, ...how: []) =>
      how.length === 0 && Number.isInteger(value) && value >= 0 && value < 1000
        ? digitsIn(locale, String(value))
        : all.number(value, ...how)) as typeof all.number;
    return { ...all, number };
  }, [locale, timeZone]);
}

/** Codes such as room numbers: digits change with the language, nothing else does. */
export function useDigits() {
  const locale = useLocale();
  return (code: string) => digitsIn(locale, code);
}

const digitsIn = (locale: string, code: string) =>
  locale === 'bn'
    ? code.replace(/\d/g, (digit) => String.fromCharCode(0x09e6 + Number(digit)))
    : code;
