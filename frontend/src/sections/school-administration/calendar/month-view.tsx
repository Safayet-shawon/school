'use client';

import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AcademicReference, CalendarEvent, EventCategory } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Select } from '@/design-system/components/select';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { Link } from '@/i18n/navigation';
import { useCanAnywhere, useWorkspace } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { usePlanningCalendar } from '@/shared/academic-planning/queries';
import { useRecords } from '../kit/queries';
import { useMayManage, useRecordForm } from '../kit/records-panel';
import { useDates } from '../kit/use-dates';
import { useWeekdays } from '../kit/use-weekdays';
import { EventForm } from './event-parts';
import { eventCategories, eventLooks, monthDays, monthQuery, shiftMonth } from './event-rules';

const EventDialog = whenOpened(() => import('./event-dialog').then((module) => module.EventDialog));

const everything = '*';
const most = 3;

export function MonthView({ reference }: { reference: AcademicReference }) {
  const t = useTranslations('Admin.calendar');
  const words = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const format = useFormat();
  const mayManage = useMayManage('events');
  const { weekStartsOn } = useWorkspace().institution;
  const [month, setMonth] = useState(reference.today.slice(0, 7));
  const [category, setCategory] = useState<string>(everything);
  const [day, setDay] = useState<string | undefined>();
  const [opened, setOpened] = useState<{ open: boolean; id: string | null }>({
    open: false,
    id: null,
  });
  const form = useRecordForm<'events'>();
  const query = useRecords('events', monthQuery(month, weekStartsOn));
  // The published routines stand beside the dates that close the school.
  const days = monthDays(month, weekStartsOn);
  const maySeeRoutines = useCanAnywhere()('timetables.view');
  const planned = usePlanningCalendar({ from: days[0]!, to: days.at(-1)! }, maySeeRoutines);
  const lessons = new Map(planned.data?.map((item) => [item.date, item.lessons]));
  const add = (on?: string) => {
    setDay(on);
    form.show(null);
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3.5 md:px-6">
        <div className="flex items-center gap-1 max-sm:w-full">
          <IconButton label={t('previous')} onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeft aria-hidden />
          </IconButton>
          <h2
            aria-live="polite"
            className="min-w-44 text-center text-heading font-semibold max-sm:flex-1"
          >
            {format.dateTime(new Date(`${month}-01T12:00:00Z`), {
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
            })}
          </h2>
          <IconButton label={t('next')} onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRight aria-hidden />
          </IconButton>
        </div>
        {month === reference.today.slice(0, 7) ? null : (
          <Button variant="secondary" onClick={() => setMonth(reference.today.slice(0, 7))}>
            {words('today')}
          </Button>
        )}
        <Select
          aria-label={words('category')}
          value={category}
          onValueChange={setCategory}
          options={[
            { value: everything, label: words('allCategories') },
            ...eventCategories.map((value) => ({ value, label: t(`cat_${value}`) })),
          ]}
          className="sm:ml-auto sm:w-auto sm:min-w-44"
        />
        {mayManage ? (
          <Button onClick={() => add()} className="max-sm:w-full">
            <Plus aria-hidden />
            {t('add')}
          </Button>
        ) : null}
      </div>
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {({ items }) => (
          <>
            <Grid
              month={month}
              today={reference.today}
              lessons={lessons}
              events={items.filter((item) => category === everything || item.category === category)}
              onOpen={(id) => setOpened({ open: true, id })}
              onAdd={mayManage ? add : undefined}
            />
            <EventDialog
              open={opened.open}
              onOpenChange={(open: boolean) => setOpened((current) => ({ ...current, open }))}
              event={items.find((item) => item.id === opened.id) ?? null}
              onEdit={(event: CalendarEvent) => {
                setOpened({ open: false, id: null });
                form.show(event);
              }}
            />
          </>
        )}
      </QueryView>
      <EventForm
        key={form.key}
        {...form.props}
        filters={{ startsOn: day, category: category === everything ? undefined : category }}
      />
    </Card>
  );
}

interface GridProps {
  month: string;
  today: string;
  events: readonly CalendarEvent[];
  /** How many published lessons each day has. */
  lessons: ReadonlyMap<string, number>;
  onOpen: (id: string) => void;
  onAdd?: (day: string) => void;
}

function Grid({ month, today, events, lessons, onOpen, onAdd }: GridProps) {
  const t = useTranslations('Admin.calendar');
  const format = useFormat();
  const localized = useLocalized();
  const { weekStartsOn, weekend } = useWorkspace().institution;
  const long = useWeekdays();
  const short = useWeekdays('short');
  const [expanded, setExpanded] = useState<string | null>(null);
  const days = monthDays(month, weekStartsOn);
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7));
  const order = Array.from({ length: 7 }, (_, i) => (i + weekStartsOn) % 7);
  const date = (day: string) => new Date(`${day}T12:00:00Z`);
  const on = (day: string) =>
    events.filter((event) => event.startsOn <= day && event.endsOn >= day);
  const inMonth = events.filter(
    (event) => event.startsOn.slice(0, 7) <= month && event.endsOn.slice(0, 7) >= month,
  );

  return (
    <>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="border-b border-line">
            {order.map((day) => (
              <th
                key={day}
                scope="col"
                abbr={long[day]}
                className="h-9 text-caption font-semibold text-ink-secondary"
              >
                {short[day]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]} className="border-b border-line last:border-b-0 max-md:last:border-b">
              {week.map((day) => {
                const own = on(day);
                const shown = expanded === day ? own : own.slice(0, most);
                const outside = day.slice(0, 7) !== month;
                const rest = (weekend as number[]).includes(date(day).getUTCDay());
                const number = format.dateTime(date(day), { day: 'numeric', timeZone: 'UTC' });
                return (
                  <td
                    key={day}
                    className={cn(
                      'group h-13 border-r border-line p-1 align-top last:border-r-0 md:h-28 md:p-1.5',
                      (rest || outside) && 'bg-canvas',
                    )}
                  >
                    <div className="flex items-center justify-between max-md:justify-center">
                      <time
                        dateTime={day}
                        aria-current={day === today ? 'date' : undefined}
                        className={cn(
                          'grid size-7 place-items-center rounded-full text-label font-medium tabular-nums aria-[current=date]:bg-primary aria-[current=date]:font-semibold aria-[current=date]:text-white',
                          outside && 'text-ink-muted',
                        )}
                      >
                        {number}
                      </time>
                      {onAdd ? (
                        <button
                          type="button"
                          onClick={() => onAdd(day)}
                          aria-label={t('addOn', {
                            day: format.dateTime(date(day), {
                              day: 'numeric',
                              month: 'long',
                              timeZone: 'UTC',
                            }),
                          })}
                          className="grid size-7 place-items-center rounded-control text-ink-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-primary-soft hover:text-primary focus-visible:opacity-100 max-md:hidden"
                        >
                          <Plus className="size-4" aria-hidden />
                        </button>
                      ) : null}
                    </div>
                    <ul className="mt-1 grid grid-cols-1 gap-1 max-md:hidden">
                      {shown.map((event) => {
                        const { icon: Icon, className } = eventLooks[event.category];
                        return (
                          <li key={event.id}>
                            <button
                              type="button"
                              onClick={() => onOpen(event.id)}
                              title={localized(event.title)}
                              className={cn(
                                'flex min-h-6 w-full items-center gap-1 rounded-xs px-1.5 text-left text-caption font-medium hover:underline',
                                className,
                                event.status === 'cancelled' && 'line-through opacity-70',
                              )}
                            >
                              <Icon className="size-3.5 shrink-0" aria-hidden />
                              <span className="truncate">{localized(event.title)}</span>
                            </button>
                          </li>
                        );
                      })}
                      {own.length > shown.length ? (
                        <li>
                          <button
                            type="button"
                            onClick={() => setExpanded(day)}
                            className="min-h-6 px-1.5 text-caption font-semibold text-primary hover:underline"
                          >
                            {t('more', { count: format.number(own.length - shown.length) })}
                          </button>
                        </li>
                      ) : null}
                    </ul>
                    {lessons.get(day) ? (
                      <Link
                        href={`/admin/routines?view=day&date=${day}`}
                        aria-label={t('lessonsOn', {
                          count: lessons.get(day)!,
                          day: format.dateTime(date(day), {
                            day: 'numeric',
                            month: 'long',
                            timeZone: 'UTC',
                          }),
                        })}
                        className="mt-1 flex min-h-6 items-center px-1.5 text-caption text-ink-muted hover:text-primary hover:underline max-md:hidden"
                      >
                        {t('lessons', { count: lessons.get(day)! })}
                      </Link>
                    ) : null}
                    {/* A phone has no room for titles. They follow below the month. */}
                    <span aria-hidden className="mt-0.5 flex justify-center gap-0.5 md:hidden">
                      {own.slice(0, most).map((event) => (
                        <Dot key={event.id} category={event.category} />
                      ))}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Agenda events={inMonth} onOpen={onOpen} />
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line px-6 py-3 text-caption text-ink-secondary max-md:hidden">
        {eventCategories.map((category) => {
          const { icon: Icon, className } = eventLooks[category];
          return (
            <li key={category} className="flex items-center gap-1.5">
              <span className={cn('grid size-5 place-items-center rounded-xs', className)}>
                <Icon className="size-3.5" aria-hidden />
              </span>
              {t(`cat_${category}`)}
            </li>
          );
        })}
      </ul>
    </>
  );
}

const Dot = ({ category }: { category: EventCategory }) => (
  <span className={cn(eventLooks[category].className, 'size-1.5 rounded-full bg-current')} />
);

function Agenda({
  events,
  onOpen,
}: {
  events: readonly CalendarEvent[];
  onOpen: (id: string) => void;
}) {
  const t = useTranslations('Admin.calendar');
  const localized = useLocalized();
  const dates = useDates();
  if (events.length === 0) {
    return <p className="px-4 py-6 text-center text-ink-secondary md:hidden">{t('emptyMonth')}</p>;
  }
  return (
    <ul className="divide-y divide-line md:hidden">
      {events.map((event) => {
        const { icon: Icon, className } = eventLooks[event.category];
        return (
          <li key={event.id}>
            <button
              type="button"
              onClick={() => onOpen(event.id)}
              className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left"
            >
              <span
                className={cn('grid size-9 shrink-0 place-items-center rounded-control', className)}
              >
                <Icon className="size-4.5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    'block font-medium',
                    event.status === 'cancelled' && 'line-through',
                  )}
                >
                  {localized(event.title)}
                </span>
                <span className="block text-label text-ink-muted">
                  {dates.range(event.startsOn, event.endsOn)}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
