'use client';

import { useTranslations } from 'next-intl';
import type { AttendanceValue, RegisterSummary } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';

type Named = Pick<
  RegisterSummary,
  'section' | 'subject' | 'date' | 'period' | 'startsAt' | 'endsAt' | 'checkpoint'
>;

/** The same names for a register and for a mark on every page. */
export function useRegisterWords() {
  const t = useTranslations('Teaching');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  /** What was said beyond the status itself. */
  const extras = ({ minutesLate, leftAt, note }: AttendanceValue) =>
    [
      minutesLate ? t('register.minutes', { count: minutesLate }) : null,
      leftAt ? t('register.leftAtTime', { time: dates.clock(leftAt) }) : null,
      note || null,
    ]
      .filter(Boolean)
      .join(', ');
  return {
    title: (register: Pick<Named, 'section' | 'subject'>) =>
      `${localized(register.subject.name)}, ${localized(register.section.name)}`,
    when: (register: Pick<Named, 'date' | 'startsAt' | 'endsAt'>) =>
      `${format.dateTime(new Date(`${register.date}T12:00:00Z`), 'weekday', { timeZone: 'UTC' })}, ${dates.hours(register.startsAt, register.endsAt)}`,
    /** Which check of the day this is. */
    check: (register: Pick<Named, 'checkpoint'>) => t(`checkpoint.${register.checkpoint}`),
    extras,
    /** The mark with what belongs to it, for example "12 minutes late, left at 11:30". */
    value: (value: AttendanceValue) =>
      [value.minutesLate ? null : t(`status.${value.status}`), extras(value)]
        .filter(Boolean)
        .join(', '),
  };
}
