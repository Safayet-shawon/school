'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

/** Where a page may keep the words for a problem, the closest first. */
const places = ['Planning.errors', 'Apply.errors', 'Admin.errors'] as const;

/** Forms and the API name a problem with the same short code. This turns it into words. */
export function useErrorText() {
  const t = useTranslations();
  return useCallback(
    (code: string | undefined) => {
      if (!code) return undefined;
      for (const place of places) {
        const key = `${place}.${code}` as 'Admin.errors.other';
        if (t.has(key)) return t(key);
      }
      return t('Common.fixThis');
    },
    [t],
  );
}
