'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { useFormat } from '@/i18n/use-format';

/** Where a page may keep the words for a problem, the closest first. */
const places = ['Teaching.errors', 'Planning.errors', 'Apply.errors', 'Admin.errors'] as const;

/** Forms and the API name a problem with the same short code. This turns it into words. */
export function useErrorText() {
  const t = useTranslations();
  const format = useFormat();
  return useCallback(
    (code: string | undefined, most?: number) => {
      if (!code) return undefined;
      if (code === 'too_long' && most) {
        return t('Common.tooLong', { most: format.number(most) });
      }
      for (const place of places) {
        const key = `${place}.${code}` as 'Admin.errors.other';
        if (t.has(key)) return t(key);
      }
      return t('Common.fixThis');
    },
    [t, format],
  );
}
