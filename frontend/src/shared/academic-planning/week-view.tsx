'use client';

import { CalendarOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Schedule, ScheduleDay, ScheduledLesson } from '@/api/types';
import { StateMessage } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { DayStrip } from './day-strip';
import { LessonCard, type Known } from './lesson-card';
import { freeSpans, scheduleRows, type LessonRow } from './schedule-rows';

interface WeekViewProps {
  schedule: Schedule;
  today: string;
  caption: string;
  known?: readonly Known[];
  me?: string;
  /** Marks gaps between lessons. For one person's routine only. */
  showFree?: boolean;
}

/** A grid on wide screens and on paper. On a phone one day at a time, as a list. */
export function WeekView(props: WeekViewProps) {
  const { schedule, today } = props;
  const days = schedule.days.filter((day) => day.open || day.lessons.length > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const shown =
    days.find((day) => day.date === picked) ?? days.find((day) => day.date >= today) ?? days[0];
  return (
    <>
      <div className="max-md:hidden print:block">
        <WeekGrid {...props} />
      </div>
      <div className="md:hidden print:hidden">
        <DayStrip
          days={schedule.days}
          value={shown?.date ?? null}
          today={today}
          onChange={setPicked}
        />
        {shown ? <DayList {...props} day={shown} /> : null}
      </div>
    </>
  );
}

function WeekGrid({ schedule, today, caption, known, me, showFree }: WeekViewProps) {
  const t = useTranslations('Planning.schedule');
  const format = useFormat();
  const localized = useLocalized();
  const dates = useDates();
  const rows = scheduleRows(schedule.days);
  // A closed day keeps its column only when the school would otherwise be open.
  const days = schedule.days.filter(
    (day) => day.open || day.lessons.length > 0 || day.events.length > 0,
  );
  const shifts = new Set(rows.map((row) => (row.kind === 'lesson' ? row.shiftId : null)));
  shifts.delete(null);
  const crowded = rows.some(
    (row) => row.kind === 'lesson' && [...row.cells.values()].some((items) => items.length > 1),
  );
  return (
    <div
      className="overflow-x-auto"
      // Reachable by keyboard, because it scrolls sideways when many days stand side by side.
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table
        className={cn('w-full table-fixed border-collapse', crowded ? 'min-w-4xl' : 'min-w-2xl')}
      >
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            <th
              scope="col"
              className="w-28 px-3 py-2.5 text-left text-caption font-semibold text-ink-secondary lg:w-32 lg:pl-6"
            >
              {t('time')}
            </th>
            {days.map((day) => (
              <th
                key={day.date}
                scope="col"
                aria-current={day.date === today ? 'date' : undefined}
                className="px-1.5 py-2.5 text-left align-top text-label font-semibold aria-[current=date]:text-primary"
              >
                {format.dateTime(new Date(`${day.date}T12:00:00Z`), {
                  weekday: 'long',
                  timeZone: 'UTC',
                })}
                <span className="block text-caption font-medium text-ink-muted">
                  {format.dateTime(new Date(`${day.date}T12:00:00Z`), 'dayMonth', {
                    timeZone: 'UTC',
                  })}
                  {day.date === today ? ` · ${t('today')}` : ''}
                </span>
                <DayNotes day={day} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) =>
            row.kind === 'pause' ? (
              <tr key={row.key} className="border-b border-line bg-canvas">
                <th
                  scope="row"
                  className="px-3 py-1.5 text-left text-caption font-medium text-ink-muted tabular-nums lg:pl-6"
                >
                  {dates.clock(row.startsAt)}
                </th>
                <td
                  colSpan={days.length}
                  className="px-1.5 py-1.5 text-caption font-medium text-ink-secondary"
                >
                  {localized(row.pause.name)}
                </td>
              </tr>
            ) : (
              <tr key={row.key} className="border-b border-line align-top last:border-b-0">
                <th scope="row" className="px-3 py-2 text-left font-normal lg:pl-6">
                  <PeriodLabel row={row} />
                </th>
                {days.map((day) => {
                  const lessons = row.cells.get(day.date) ?? [];
                  return (
                    <td key={day.date} className="h-px p-1">
                      {lessons.length > 0 ? (
                        <div className="grid h-full gap-1">
                          {lessons.map((lesson) => (
                            <LessonCard
                              key={lesson.id}
                              lesson={lesson}
                              known={known}
                              me={me}
                              time={
                                lesson.startsAt !== row.startsAt || lesson.endsAt !== row.endsAt
                              }
                            />
                          ))}
                        </div>
                      ) : (
                        <EmptyCell open={day.open} free={showFree} />
                      )}
                    </td>
                  );
                })}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

function PeriodLabel({ row }: { row: LessonRow }) {
  const localized = useLocalized();
  const dates = useDates();
  return (
    <>
      <span className="block text-label font-semibold">{localized(row.period.name)}</span>
      <span className="block text-caption text-ink-muted tabular-nums">
        {dates.clock(row.startsAt)}
        <br />
        {dates.clock(row.endsAt)}
      </span>
    </>
  );
}

function EmptyCell({ open, free }: { open: boolean; free?: boolean }) {
  const t = useTranslations('Planning.schedule');
  if (!open) return <span className="sr-only">{t('closed')}</span>;
  return (
    <div className="grid h-full min-h-12 place-items-center rounded-control border border-dashed border-line text-caption text-ink-muted">
      {free ? t('free') : <span className="sr-only">{t('noLessons')}</span>}
    </div>
  );
}

function DayNotes({ day }: { day: ScheduleDay }) {
  const t = useTranslations('Planning.schedule');
  const localized = useLocalized();
  return (
    <>
      {day.open ? null : (
        <span className="block text-caption font-semibold text-danger">{t('closed')}</span>
      )}
      {day.events.map((event) => (
        <span key={event.id} className="block text-caption font-medium text-ink-secondary">
          {localized(event.title)}
        </span>
      ))}
    </>
  );
}

type Line =
  | { kind: 'lesson'; at: string; lesson: ScheduledLesson }
  | { kind: 'pause' | 'free'; at: string; until: string; name: string };

interface DayListProps extends Omit<WeekViewProps, 'schedule' | 'today' | 'caption'> {
  day: ScheduleDay;
}

/** One day from the first bell to the last. */
export function DayList({ day, known, me, showFree }: DayListProps) {
  const t = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const lines: Line[] = [
    ...day.lessons.map((lesson): Line => ({ kind: 'lesson', at: lesson.startsAt, lesson })),
    ...(day.lessons.length === 0 ? [] : day.pauses).map((pause): Line => ({
      kind: 'pause',
      at: pause.startsAt,
      until: pause.endsAt,
      name: localized(pause.name),
    })),
    ...(showFree ? freeSpans(day.lessons, day.pauses) : []).map((span): Line => ({
      kind: 'free',
      at: span.startsAt,
      until: span.endsAt,
      name: t('free'),
    })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  if (day.lessons.length === 0) {
    return (
      <StateMessage
        icon={CalendarOff}
        title={day.open ? t('noLessons') : t('closed')}
        description={day.events.map((event) => localized(event.title)).join(', ') || undefined}
      />
    );
  }
  return (
    <div className="px-4 py-4 md:px-6">
      {day.events.length > 0 ? (
        <p className="mb-3 text-label font-medium text-ink-secondary">
          {day.events.map((event) => localized(event.title)).join(', ')}
        </p>
      ) : null}
      <ol className="grid gap-2">
        {lines.map((line) =>
          line.kind === 'lesson' ? (
            <li key={line.lesson.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
              <span className="pt-2 text-caption text-ink-secondary tabular-nums">
                <span className="block font-semibold text-ink">
                  {dates.clock(line.lesson.startsAt)}
                </span>
                {dates.clock(line.lesson.endsAt)}
              </span>
              <LessonCard lesson={line.lesson} known={known} me={me} />
            </li>
          ) : (
            <li
              key={`${line.kind}-${line.at}-${line.name}`}
              className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-3 text-caption text-ink-muted"
            >
              <span className="tabular-nums">{dates.clock(line.at)}</span>
              <span
                className={cn(
                  'rounded-control px-2.5 py-1.5',
                  line.kind === 'free' ? 'border border-dashed border-line' : 'bg-canvas',
                )}
              >
                {line.name}
              </span>
            </li>
          ),
        )}
      </ol>
    </div>
  );
}
