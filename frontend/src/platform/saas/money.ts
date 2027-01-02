import type { Language, PlatformCurrency } from '@/api/types';
import { formatMinor } from '../finance/money';

/** "৳1,25,000" or "$1,250.50". The amount stays a whole number of the smallest unit throughout. */
export function formatPlatformMoney(
  minor: number,
  currency: PlatformCurrency,
  language: Language,
): string {
  if (currency === 'BDT') return formatMinor(minor, language);
  const digits = String(Math.abs(minor)).padStart(3, '0');
  const [whole, cents] = [BigInt(digits.slice(0, -2)), digits.slice(-2)];
  const locale = language === 'bn' ? 'bn-BD' : 'en-US';
  const number = new Intl.NumberFormat(locale).format(whole);
  const rest =
    cents === '00'
      ? ''
      : `.${language === 'bn' ? cents.replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!) : cents}`;
  return `${minor < 0 ? '−' : ''}$${number}${rest}`;
}
