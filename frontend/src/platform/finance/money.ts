import type { Language } from '@/api/types';

/**
 * Money is a whole number of poisha from the first key press to the last report. Taka with a
 * decimal point exist only as text: they are read and written digit by digit, never calculated.
 */
const mostMinor = 100_000_000_000;

export const isMinor = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

export const addUp = (amounts: readonly number[]) => amounts.reduce((sum, item) => sum + item, 0);

export const sumOf = <T>(rows: readonly T[], amount: (row: T) => number) =>
  rows.reduce((sum, row) => sum + amount(row), 0);

/** A whole percentage of an amount. Half a poisha counts as one. */
export const percentOf = (minor: number, percent: number) =>
  Math.floor((minor * percent + 50) / 100);

const latin = (value: string) =>
  value.replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));

/** Reads "1,250.50" or "১২৫০.৫". Anything else is nothing, and nothing is ever guessed. */
export function parseTaka(input: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(
    latin(input)
      .trim()
      .replace(/,(?=\d)/g, ''),
  );
  if (!match) return null;
  const minor = Number(match[1] + (match[2] ?? '').padEnd(2, '0'));
  return minor <= mostMinor ? minor : null;
}

/** The two halves of an amount, as text. */
const halves = (minor: number) => {
  const digits = String(Math.abs(minor)).padStart(3, '0');
  return { taka: digits.slice(0, -2), poisha: digits.slice(-2) };
};

/** For files and form fields: "1250.50", in Latin digits and without grouping. */
export function plainTaka(minor: number) {
  const { taka, poisha } = halves(minor);
  return `${minor < 0 ? '-' : ''}${taka}.${poisha}`;
}

/** "৳1,25,000" or "৳১,২৫,০০০.৫০", grouped the way people here read it. */
export function formatMinor(minor: number, language: Language, { exact = false } = {}) {
  const locale = language === 'bn' ? 'bn-BD' : 'en-IN';
  const { taka, poisha } = halves(minor);
  const whole = new Intl.NumberFormat(locale).format(BigInt(taka));
  const rest = exact || poisha !== '00' ? `.${poisha}` : '';
  const local =
    language === 'bn' ? rest.replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!) : rest;
  return `${minor < 0 ? '−' : ''}৳${whole}${local}`;
}
