'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/design-system/lib/cn';
import { useFormat } from '@/i18n/use-format';

interface DayStripProps {
  days: readonly { date: string; open: boolean; lessons?: readonly unknown[] }[];
  value: string | null;
  today: string;
  onChange: (date: string) => void;
}

/** The days of a week as large buttons, for phones. */
export function DayStrip({ days, value, today, onChange }: DayStripProps) {
  const t = useTranslations('Planning.schedule');
  const format = useFormat();
  return (
    <div
      role="group"
      aria-label={t('dayPicker')}
      className="grid auto-cols-fr grid-flow-col gap-1 border-b border-line px-3 py-3"
    >
      {days
        .filter((day) => day.open || (day.lessons?.length ?? 0) > 0)
        .map(({ date }) => {
          const at = new Date(`${date}T12:00:00Z`);
          return (
            <button
              key={date}
              type="button"
              aria-pressed={date === value}
              onClick={() => onChange(date)}
              className="grid min-h-14 place-items-center rounded-control py-1.5 text-caption font-medium text-ink-secondary transition-colors hover:bg-canvas aria-pressed:bg-primary aria-pressed:text-white"
            >
              <span>
                <span className="sr-only">
                  {format.dateTime(at, { weekday: 'long', timeZone: 'UTC' })}
                </span>
                <span aria-hidden>
                  {format.dateTime(at, { weekday: 'short', timeZone: 'UTC' })}
                </span>
              </span>
              <span
                className={cn(
                  'text-body font-semibold tabular-nums',
                  date === today && date !== value && 'text-primary underline underline-offset-4',
                )}
              >
                {format.dateTime(at, { day: 'numeric', timeZone: 'UTC' })}
              </span>
              {date === today ? <span className="sr-only">{t('today')}</span> : null}
            </button>
          );
        })}
    </div>
  );
}
