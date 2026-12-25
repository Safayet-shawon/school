import { useLocale } from 'next-intl';

/** Text an institution writes itself, stored in both languages. */
export interface LocalizedText {
  en: string;
  bn: string;
}

/** Falls back to the other language so a half-translated record is never blank. */
export function pickText(text: LocalizedText, locale: string): string {
  const [first, second] = locale === 'bn' ? [text.bn, text.en] : [text.en, text.bn];
  return first || second;
}

export function useLocalized() {
  const locale = useLocale();
  return (text: LocalizedText) => pickText(text, locale);
}
