'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button, IconButton } from '@/design-system/components/button';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { addDays } from '@/shared/school-time';
import { datesOf, shiftMonth, type ScheduleSpan } from './dates';

interface DateStepsProps {
  span: ScheduleSpan;
  day: string;
  today: string;
  weekStartsOn: number;
  onChange: (day: string) => void;
}

const names = {
  day: ['previousDay', 'nextDay'],
  week: ['previousWeek', 'nextWeek'],
  month: ['previousMonth', 'nextMonth'],
} as const;

/** Moves a view back and forth in time, and back to today. */
export function DateSteps({ span, day, today, weekStartsOn, onChange }: DateStepsProps) {
  const t = useTranslations('Planning.routines');
  const words = useTranslations('Planning.schedule');
  const format = useFormat();
  const dates = useDates();
  const step = (by: number) =>
    onChange(span === 'month' ? shiftMonth(day, by) : addDays(day, span === 'week' ? 7 * by : by));
  const { from, to } = datesOf(span, day, weekStartsOn);
  const here = datesOf(span, today, weekStartsOn).from === from;
  const at = new Date(`${day}T12:00:00Z`);
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:w-full print:hidden">
      <div className="flex items-center gap-1 max-sm:w-full">
        <IconButton label={t(names[span][0])} onClick={() => step(-1)}>
          <ChevronLeft aria-hidden />
        </IconButton>
        <p aria-live="polite" className="min-w-44 text-center font-semibold max-sm:flex-1">
          {span === 'day'
            ? format.dateTime(at, 'weekday', { timeZone: 'UTC' })
            : span === 'week'
              ? dates.range(from, to)
              : format.dateTime(at, { month: 'long', year: 'numeric', timeZone: 'UTC' })}
        </p>
        <IconButton label={t(names[span][1])} onClick={() => step(1)}>
          <ChevronRight aria-hidden />
        </IconButton>
      </div>
      {here ? null : (
        <Button variant="secondary" onClick={() => onChange(today)}>
          {words('today')}
        </Button>
      )}
    </div>
  );
}
