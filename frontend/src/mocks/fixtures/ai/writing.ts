import type { AiLanguage, LocalizedText } from '@/api/types';

/** Every number in a Bengali sentence is written with Bengali digits. */
export const bnDigits = (value: string | number) =>
  String(value).replace(/\d/g, (digit) => '০১২৩৪৫৬৭৮৯'[Number(digit)]!);

/** Writes one text in one language. Templates are written once, with both wordings side by side. */
export interface Pen {
  language: AiLanguage;
  t: (en: string, bn: string) => string;
  n: (value: number) => string;
}

export const penOf = (language: AiLanguage): Pen => ({
  language,
  t: (en, bn) => (language === 'bn' ? bn : en),
  n: (value) => (language === 'bn' ? bnDigits(value) : String(value)),
});

export const inBoth = (write: (pen: Pen) => string): LocalizedText => ({
  en: write(penOf('en')),
  bn: write(penOf('bn')),
});

/** The same words always lead to the same number, so the same request writes the same draft. */
export function seedOf(text: string) {
  let hash = 2166136261;
  for (const letter of text) {
    hash ^= letter.codePointAt(0)!;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A fixed order that depends on the seed alone. */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  let state = seed || 1;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const other = state % (index + 1);
    [copy[index], copy[other]] = [copy[other]!, copy[index]!];
  }
  return copy;
}
