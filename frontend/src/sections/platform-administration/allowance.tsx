'use client';

import { useTranslations } from 'next-intl';
import type { PlatformAllowance } from '@/api/types';
import { useFormat } from '@/i18n/use-format';
import { TextField, TwoColumns } from '@/shared/forms/fields';
import { unitsOf } from './schemas';

export interface AllowanceText {
  aiIncluded: string;
  aiLimit: string;
  smsIncluded: string;
  smsLimit: string;
}
const write = (value: number | null) => (value === null ? '' : String(value));

export const allowanceText = (value: PlatformAllowance): AllowanceText => ({
  aiIncluded: write(value.aiIncluded),
  aiLimit: write(value.aiLimit),
  smsIncluded: write(value.smsIncluded),
  smsLimit: write(value.smsLimit),
});
export const allowanceOf = (value: AllowanceText): PlatformAllowance => ({
  aiIncluded: Number(value.aiIncluded),
  aiLimit: unitsOf(value.aiLimit),
  smsIncluded: Number(value.smsIncluded),
  smsLimit: unitsOf(value.smsLimit),
});

/** What is included in a month and where use stops, for both meters. */
export function AllowanceFields() {
  const t = useTranslations('Platform.usage');
  return (
    <fieldset className="grid gap-4">
      <legend className="mb-1.5 font-semibold">{t('allowance')}</legend>
      <TwoColumns>
        {(['ai', 'sms'] as const).flatMap((kind) => [
          <TextField
            key={`${kind}-included`}
            name={`allowance.${kind}Included`}
            label={t(`${kind}Included`)}
            inputMode="numeric"
            required
          />,
          <TextField
            key={`${kind}-limit`}
            name={`allowance.${kind}Limit`}
            label={t(`${kind}Limit`)}
            hint={t('limitHint')}
            inputMode="numeric"
          />,
        ])}
      </TwoColumns>
    </fieldset>
  );
}

export function useAllowanceFacts() {
  const t = useTranslations('Platform.usage');
  const format = useFormat();
  return (value: PlatformAllowance): (readonly [string, string])[] =>
    (['ai', 'sms'] as const).map((kind) => {
      const limit = value[`${kind}Limit`];
      return [
        t(kind),
        t('perMonth', {
          included: format.number(value[`${kind}Included`]),
          limit: limit === null ? t('noLimit') : t('limit', { limit: format.number(limit) }),
        }),
      ] as const;
    });
}
