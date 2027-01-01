'use client';

import { useTranslations } from 'next-intl';
import { Field } from '@/design-system/components/field';
import { DateInput } from '@/design-system/components/input';
import { aiLimits } from '@/platform/ai/paper-plan';
import { useErrorText } from '@/shared/forms/use-error-text';
import { addDays, daysBetween } from '@/shared/school-time';

export interface Period {
  from: string;
  to: string;
}

/** The days a page looks at first: four weeks up to today. */
export const lastWeeks = (today: string): Period => ({ from: addDays(today, -27), to: today });

/** What is wrong with a period, before anybody is asked about it. The API checks it again. */
export function periodError({ from, to }: Period, today: string) {
  if (!from || !to) return 'choose';
  if (from > to) return 'range';
  if (to > today) return 'future';
  return daysBetween(from, to).length > aiLimits.days ? 'too_long' : null;
}

export function PeriodFields({
  value,
  today,
  error,
  onChange,
}: {
  value: Period;
  today: string;
  error?: string | null;
  onChange: (value: Period) => void;
}) {
  const t = useTranslations('Ai.period');
  const words = useErrorText('Ai.errors');
  return (
    <>
      <Field label={t('from')}>
        <DateInput
          value={value.from}
          max={today}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
        />
      </Field>
      <Field label={t('to')} error={words(error ?? undefined)}>
        <DateInput
          value={value.to}
          max={today}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
        />
      </Field>
    </>
  );
}
