'use client';

import { useTranslations } from 'next-intl';
import type { ComponentProps } from 'react';
import * as z from 'zod/mini';
import { TextField } from '@/shared/forms/fields';
import { parseTaka } from '@/platform/finance/money';

/** Taka as somebody types it. The form sends `parseTaka` of it, never a decimal number. */
export const taka = () =>
  z.string().check(z.refine((text) => (parseTaka(text) ?? 0) > 0, 'amount'));

export function MoneyField(props: Omit<ComponentProps<typeof TextField>, 'inputMode'>) {
  const t = useTranslations('Finance.common');
  return <TextField inputMode="decimal" hint={t('takaHint')} {...props} />;
}
