'use client';

import { useTranslations } from 'next-intl';
import { useFormat } from '@/i18n/use-format';
import { cn } from '@/design-system/lib/cn';

/** The roll number in front of a name, in the digits of the reader's language. */
export function Roll({ roll, className }: { roll: number | null; className?: string }) {
  const t = useTranslations('Teaching.register');
  const format = useFormat();
  return (
    <span className={cn('min-w-6 shrink-0 text-label text-ink-muted tabular-nums', className)}>
      <span className="sr-only">{t('roll')} </span>
      {roll === null ? '–' : format.number(roll)}
    </span>
  );
}
