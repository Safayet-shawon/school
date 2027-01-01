'use client';

import { useTranslations } from 'next-intl';
import { LetterCount } from '@/design-system/components/letter-count';
import { useFormat } from '@/i18n/use-format';

/** Counts the letters of a long text against the most the school's records can hold. */
export function Letters({ text, most }: { text: string; most: number }) {
  const t = useTranslations('Common');
  const format = useFormat();
  // Spaces at the ends are not saved, so they do not count.
  const used = text.trim().length;
  return (
    <LetterCount
      used={used}
      most={most}
      label={t('letters', { used: format.number(used), most: format.number(most) })}
      warning={t('tooLong', { most: format.number(most) })}
    />
  );
}
