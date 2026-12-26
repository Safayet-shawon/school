'use client';

import { useTranslations } from 'next-intl';
import type { PromotionCounts } from '@/api/types';

/** "38 go to the next class, 2 repeat". What does not happen is not mentioned. */
export function useCountWords() {
  const t = useTranslations('Students.promotion');
  return ({ promote, repeat, complete }: PromotionCounts) =>
    [
      promote > 0 && t('countPromote', { count: promote }),
      repeat > 0 && t('countRepeat', { count: repeat }),
      complete > 0 && t('countComplete', { count: complete }),
    ]
      .filter(Boolean)
      .join(', ');
}
