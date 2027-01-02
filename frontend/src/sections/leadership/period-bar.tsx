'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import type { LeadershipQuery } from '@/api/services/leadership';
import type { LeadershipPeriod, LocalizedText } from '@/api/types';
import { DateInput } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { Alert } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { isCountable, mostDays, periods } from './views';

interface PeriodBarProps {
  query: LeadershipQuery;
  onChange: (key: string, value: string | undefined) => void;
  /** What is on screen now. A new choice starts from there. */
  shown?: {
    from: string;
    to: string;
    sections: readonly { id: string; name: LocalizedText }[];
  };
}

/** Which days and which section the figures are about. All of it stays in the address. */
export function PeriodBar({ query, onChange, shown }: PeriodBarProps) {
  const t = useTranslations('Leadership.period');
  const format = useFormat();
  const localized = useLocalized();
  const { period = 'month', from = '', to = '', sectionId } = query;
  const choose = (next: LeadershipPeriod) => {
    onChange('period', next === 'month' ? undefined : next);
    const custom = next === 'custom';
    // The days that were on screen are the best first guess for days of one's own.
    onChange('from', custom ? shown?.from : undefined);
    onChange('to', custom ? shown?.to : undefined);
  };
  return (
    <div className="mb-5 grid gap-3 print:hidden">
      <div className="flex flex-wrap items-end gap-3">
        <Segmented
          label={t('label')}
          value={period}
          onValueChange={choose}
          options={periods.map((value) => ({ value, label: t(value) }))}
          className="max-sm:w-full max-sm:*:flex-1 max-sm:*:px-1"
        />
        {period === 'custom' ? (
          <>
            <Day label={t('from')} value={from} onChange={(value) => onChange('from', value)} />
            <Day label={t('to')} value={to} onChange={(value) => onChange('to', value)} />
          </>
        ) : (
          <Day
            label={t(period === 'day' ? 'on' : 'includes')}
            value={from}
            onChange={(value) => onChange('from', value)}
          />
        )}
        {shown && shown.sections.length > 1 ? (
          <Select
            aria-label={t('section')}
            value={sectionId ?? '*'}
            onValueChange={(value) => onChange('sectionId', value === '*' ? undefined : value)}
            options={[
              { value: '*', label: t('allSections') },
              ...shown.sections.map(({ id, name }) => ({ value: id, label: localized(name) })),
            ]}
            className="sm:w-auto sm:min-w-44"
          />
        ) : null}
      </div>
      {isCountable(query) ? null : (
        <Alert
          live
          tone="warning"
          title={t('wrong', { most: format.number(mostDays) })}
          className="max-w-xl"
        />
      )}
    </div>
  );
}

function Day({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1 max-sm:min-w-36 max-sm:flex-1">
      <label htmlFor={id} className="text-caption font-semibold text-ink-secondary">
        {label}
      </label>
      <DateInput
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value || undefined)}
        className="sm:w-40"
      />
    </div>
  );
}
