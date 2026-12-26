'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

/** Forms and the API name a problem with the same short code. This turns it into words. */
export function useErrorText() {
  const t = useTranslations('Admin.errors');
  return useCallback(
    (code: string | undefined) =>
      code ? t(t.has(code as 'other') ? (code as 'other') : 'other') : undefined,
    [t],
  );
}
