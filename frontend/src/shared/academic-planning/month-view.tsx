'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { weekdaysFrom } from '@/shared/school-time';
import { useWeekdays } from '@/shared/records/use-weekdays';

export interface MonthDay {
  date: string;
  open: boolean;
  /** Short facts about the day, for example how many lessons it has. */
  facts: readonly { key: string; text: ReactNode; tone?: 'plain' | 'strong' | 'warning' }[];
}

interface MonthViewProps {
  month: string;
  days: readonly MonthDay[];
  today: string;
  caption: string;
  onDay: (date: string) => void;
  /** The day whose details stand beside the month. */
  value?: string;
}

/** A month at a glance. Phones get the same days as a list, because a cell is too small for words. */
export function MonthView({ month, days, today, caption, onDay, value }: MonthViewProps) {
  const t = useTranslations('Planning.schedule');
  const format = useFormat();
  const { weekStartsOn } = useWorkspace().institution;
  const long = useWeekdays();
  const short = useWeekdays('short');
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  );
  const at = (date: string) => new Date(`${date}T12:00:00Z`);
  const name = (date: string) => format.dateTime(at(date), 'weekday', { timeZone: 'UTC' });
  const inMonth = days.filter((day) => day.date.startsWith(month));
  return (
    <>
      <table className="w-full table-fixed border-collapse max-md:hidden print:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            {weekdaysFrom(weekStartsOn).map((weekday) => (
              <th
                key={weekday}
                scope="col"
                abbr={long[weekday]}
                className="h-9 text-caption font-semibold text-ink-secondary"
              >
                {short[weekday]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]!.date} className="border-b border-line last:border-b-0">
              {week.map((day) => (
                <td
                  key={day.date}
                  className={cn(
                    'h-24 border-r border-line p-0 align-top last:border-r-0',
                    (!day.open || !day.date.startsWith(month)) && 'bg-canvas',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onDay(day.date)}
                    aria-current={day.date === today ? 'date' : undefined}
                    aria-pressed={value === undefined ? undefined : value === day.date}
                    className="flex size-full min-h-24 flex-col gap-1 p-2 text-left transition-colors hover:bg-primary-soft focus-visible:-outline-offset-2 aria-pressed:bg-primary-soft aria-pressed:shadow-[inset_0_0_0_2px_var(--color-primary)]"
                  >
                    <span className="sr-only">{t('openDay', { day: name(day.date) })} </span>
                    <time
                      aria-hidden
                      dateTime={day.date}
                      aria-current={day.date === today ? 'date' : undefined}
                      className={cn(
                        'grid size-7 place-items-center rounded-full text-label font-medium tabular-nums aria-[current=date]:bg-primary aria-[current=date]:text-white',
                        !day.date.startsWith(month) && 'text-ink-muted',
                      )}
                    >
                      {format.dateTime(at(day.date), { day: 'numeric', timeZone: 'UTC' })}
                    </time>
                    <span className="grid gap-0.5">
                      <Facts day={day} />
                    </span>
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-line md:hidden print:hidden">
        {inMonth
          .filter((day) => day.facts.length > 0 || day.date === today)
          .map((day) => (
            <li key={day.date}>
              <button
                type="button"
                onClick={() => onDay(day.date)}
                className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-2.5 text-left"
              >
                <span
                  className={cn('font-medium', day.date === today && 'font-semibold text-primary')}
                >
                  {name(day.date)}
                </span>
                <span className="grid min-w-0 justify-items-end gap-0.5 text-right">
                  <Facts day={day} />
                </span>
              </button>
            </li>
          ))}
      </ul>
    </>
  );
}

function Facts({ day }: { day: MonthDay }) {
  const t = useTranslations('Planning.schedule');
  return (
    <>
      {day.open ? null : (
        <span className="text-caption font-semibold text-danger">{t('closed')}</span>
      )}
      {day.facts.map((fact) => (
        <span
          key={fact.key}
          className={cn(
            'block text-caption break-words text-ink-secondary',
            fact.tone === 'strong' && 'font-semibold text-ink',
            fact.tone === 'warning' && 'font-semibold text-warning',
          )}
        >
          {fact.text}
        </span>
      ))}
    </>
  );
}
