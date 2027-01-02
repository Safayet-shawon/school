'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { useFormat } from '@/i18n/use-format';

/**
 * Where a page may keep the words for a problem, the closest first. Only pages about staff load
 * the words of `Hr`, and there a code such as "twice" means something of its own.
 */
const places = [
  // Only the leadership pages load these words, and there they come first.
  'Leadership.errors',
  // Only the pages of Zerosoft26 load these words.
  'Platform.errors',
  // Only the pages about assets load these words, and there they come first.
  'Assets.errors',
  // Only the AI pages load these words, and there a code such as "running" is about a job.
  'Ai.errors',
  // Only the pages about goods load these words, and there they come first.
  'Inventory.errors',
  'Hr.errors',
  'Planning.errors',
  'Apply.errors',
  'Admin.errors',
  'Teaching.errors',
  'Discipline.errors',
  'Examinations.errors',
  'Finance.errors',
  'Portal.errors',
] as const;
type Place = (typeof places)[number];

/**
 * Forms and the API name a problem with the same short code. This turns it into words. The same
 * code can mean something else in a register than in a form, so a register says where to look first.
 */
export function useErrorText(first?: Place) {
  const t = useTranslations();
  const format = useFormat();
  return useCallback(
    (code: string | undefined, most?: number) => {
      if (!code) return undefined;
      if (code === 'too_long' && most) {
        return t('Common.tooLong', { most: format.number(most) });
      }
      for (const place of first ? [first, ...places] : places) {
        const key = `${place}.${code}` as 'Admin.errors.other';
        if (t.has(key)) return t(key);
      }
      return t('Common.fixThis');
    },
    [t, format, first],
  );
}
