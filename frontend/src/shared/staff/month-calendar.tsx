'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { StaffAttendanceMonth, StaffDay, StaffMonthSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { weekdayOf, weekdaysFrom } from '@/shared/school-time';
import { DayBadge, dayLook } from './badges';
import { Count, useClock, useHours, useShiftText } from './parts';

const tones = {
  neutral: 'bg-sunken text-ink-secondary',
  info: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
} as const;

/** The month in numbers. Leave and unrecorded days stand apart from absence. */
export function MonthCounts({ summary }: { summary: StaffMonthSummary }) {
  const t = useTranslations('Hr.month');
  const format = useFormat();
  const hours = useHours();
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-6">
      <Count label={t('dutyDays')} value={format.number(summary.dutyDays)} />
      <Count label={t('presentDays')} value={format.number(summary.presentDays)} />
      <Count
        label={t('lateDays')}
        value={format.number(summary.lateDays)}
        tone={summary.lateDays > 0 ? 'warning' : undefined}
      />
      <Count
        label={t('absentDays')}
        value={format.number(summary.absentDays)}
        tone={summary.absentDays > 0 ? 'danger' : undefined}
      />
      <Count
        label={t('leaveDays')}
        value={format.number(summary.paidLeaveDays + summary.unpaidLeaveDays)}
      />
      <Count label={t('worked')} value={hours(summary.workedMinutes)} />
    </div>
  );
}

/** One month as a calendar. A chosen day tells everything that is known about it. */
export function MonthCalendar({
  book,
  onCorrect,
}: {
  book: StaffAttendanceMonth;
  onCorrect?: (day: StaffDay) => void;
}) {
  const t = useTranslations('Hr.month');
  const words = useTranslations('Hr.dayStatus');
  const format = useFormat();
  const { weekStartsOn } = useWorkspace().institution;
  const names = useWeekdays('short');
  const [chosen, setChosen] = useState<string | null>(null);
  const day =
    book.days.find(({ date }) => date === chosen) ??
    book.days.find(({ status }) => status === 'incomplete') ??
    book.days.filter(({ status }) => status !== 'scheduled' && status !== 'off').at(-1) ??
    book.days[0];
  const blanks = book.days[0] ? (weekdayOf(book.days[0].date) - weekStartsOn + 7) % 7 : 0;
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <Card className="p-3 sm:p-4">
        <div aria-hidden className="grid grid-cols-7 gap-1 pb-1.5 text-center sm:gap-1.5">
          {weekdaysFrom(weekStartsOn).map((weekday) => (
            <span key={weekday} className="text-caption font-semibold text-ink-secondary">
              {names[weekday]}
            </span>
          ))}
        </div>
        <ul aria-label={t('calendar')} className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {book.days.map((item, index) => {
            const { tone, icon: Icon } = dayLook[item.status];
            const at = new Date(`${item.date}T12:00:00Z`);
            return (
              <li
                key={item.date}
                style={index === 0 ? { gridColumnStart: blanks + 1 } : undefined}
                className="min-w-0"
              >
                <button
                  type="button"
                  aria-pressed={item.date === day?.date}
                  onClick={() => setChosen(item.date)}
                  className={cn(
                    'flex h-14 w-full flex-col items-center justify-center gap-0.5 rounded-control border-2 border-transparent text-label transition-colors duration-(--dur-fast) hover:border-line-strong aria-pressed:border-primary sm:h-16',
                    tones[tone],
                    (item.status === 'off' || item.status === 'scheduled') && 'bg-canvas',
                  )}
                >
                  <span aria-hidden className="font-semibold tabular-nums">
                    {format.dateTime(at, { day: 'numeric', timeZone: 'UTC' })}
                  </span>
                  {item.status === 'off' || item.status === 'scheduled' ? null : (
                    <Icon className="size-4" aria-hidden />
                  )}
                  <span className="sr-only">
                    {format.dateTime(at, 'weekday', { timeZone: 'UTC' })}: {words(item.status)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Legend days={book.days} />
      </Card>
      {day ? (
        <Card className="p-4 md:p-6" aria-live="polite">
          <DayDetails day={day} />
          {onCorrect ? (
            <Correctable day={day} from={book.correctionsFrom} onCorrect={onCorrect} />
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

function Legend({ days }: { days: readonly StaffDay[] }) {
  const t = useTranslations('Hr.dayStatus');
  const seen = [...new Set(days.map(({ status }) => status))].filter(
    (status) => status !== 'off' && status !== 'scheduled',
  );
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-label text-ink-secondary">
      {seen.map((status) => {
        const { icon: Icon } = dayLook[status];
        return (
          <li key={status} className="flex items-center gap-1.5">
            <Icon className="size-4" aria-hidden />
            {t(status)}
          </li>
        );
      })}
    </ul>
  );
}

function Correctable({
  day,
  from,
  onCorrect,
}: {
  day: StaffDay;
  from: string;
  onCorrect: (day: StaffDay) => void;
}) {
  const t = useTranslations('Hr.month');
  if (day.correctionWaiting) {
    return <p className="mt-4 text-label text-ink-secondary">{t('correctionWaiting')}</p>;
  }
  // A day still to come, or one still going on, has nothing to put right yet.
  if (['scheduled', 'working', 'on_leave', 'not_recorded'].includes(day.status)) return null;
  if (day.status === 'off' && day.punches.length === 0) return null;
  if (day.date < from) {
    return <p className="mt-4 text-label text-ink-secondary">{t('correctionTooLate')}</p>;
  }
  return (
    <Button
      variant={day.status === 'incomplete' || day.status === 'absent' ? 'primary' : 'secondary'}
      className="mt-4 max-sm:w-full"
      onClick={() => onCorrect(day)}
    >
      {t('correct')}
    </Button>
  );
}

/** Every punch of a day with where it came from, and what follows from them. */
export function DayDetails({ day }: { day: StaffDay }) {
  const t = useTranslations('Hr.month');
  const issues = useTranslations('Hr.dayIssue');
  const format = useFormat();
  const localized = useLocalized();
  const clock = useClock();
  const hours = useHours();
  const shift = useShiftText();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {format.dateTime(new Date(`${day.date}T12:00:00Z`), 'weekday', { timeZone: 'UTC' })}
        </h3>
        <DayBadge status={day.status} />
      </div>
      <p className="mt-1 text-label text-ink-secondary">
        {day.leave
          ? localized(day.leave)
          : day.shift
            ? t('duty', { hours: shift(day.shift, day.date) })
            : t(`closed_${day.closed ?? 'free'}`)}
      </p>
      {day.punches.length > 0 ? (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {day.punches.map((punch) => (
            <li key={punch.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span className="w-12 text-label text-ink-secondary">{t(punch.direction)}</span>
              <span
                className={cn(
                  'font-semibold tabular-nums',
                  punch.ignored && 'text-ink-muted line-through',
                )}
              >
                {clock(punch.at, day.date)}
              </span>
              <span className="flex-1 text-right text-label text-ink-secondary">
                {punch.ignored
                  ? t('ignored')
                  : punch.source === 'correction'
                    ? t('fromCorrection')
                    : punch.device
                      ? localized(punch.device)
                      : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {day.workedMinutes > 0 || day.lateMinutes > 0 || day.earlyMinutes > 0 ? (
        <dl className="mt-3 grid grid-cols-3 gap-3 text-label">
          {(
            [
              ['worked', day.workedMinutes],
              ['late', day.lateMinutes],
              ['early', day.earlyMinutes],
            ] as const
          ).map(([key, minutes]) => (
            <div key={key}>
              <dt className="text-ink-secondary">{t(key)}</dt>
              <dd className="font-semibold tabular-nums">{minutes > 0 ? hours(minutes) : '—'}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {day.issues.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {day.issues.map((issue) => (
            <li key={issue}>
              <Badge
                tone={['missing_in', 'missing_out', 'in_twice'].includes(issue) ? 'danger' : 'info'}
              >
                {issues(issue)}
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
      {day.status === 'incomplete' ? (
        <p className="mt-3 text-label text-ink-secondary">{t('incompleteBody')}</p>
      ) : null}
    </>
  );
}
