'use client';

import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';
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

/** The same for a field of a form. Only the count is drawn again while somebody types. */
export function FieldLetters({ name, most }: { name: string; most: number }) {
  const value: unknown = useWatch({ name });
  return <Letters text={typeof value === 'string' ? value : ''} most={most} />;
}
