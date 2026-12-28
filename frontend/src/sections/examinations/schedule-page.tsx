'use client';

import { CalendarX2, ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { ExamScheduleItem } from '@/api/types';
import { IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { MonthView } from '@/shared/academic-planning/month-view';
import { PrintButton, PrintHead } from '@/shared/academic-planning/print-parts';
import { useExamOptions, useExamOverview, useExamSchedule } from '@/shared/examinations/queries';
import { scheduleQueryOf } from '@/shared/examinations/query';
import { SessionLine } from '@/shared/examinations/schedule-items';
import { useDates } from '@/shared/forms/use-dates';
import { ListToolbar } from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { addDays, daysBetween, weekStart } from '@/shared/school-time';
import { QueryView } from '@/shared/shell/query-view';

type View = 'list' | 'calendar' | 'timetable';
const views = ['list', 'calendar', 'timetable'] as const;
const keys = ['from', 'to', 'examId', 'classId', 'shiftId'] as const;

const daysOf = (items: readonly ExamScheduleItem[]) => [...new Set(items.map(({ date }) => date))];

/** Every sitting of every examination: as a list, in the calendar, or as a sheet for the wall. */
export function SchedulePage({ today }: { today: string }) {
  const t = useTranslations('Examinations.schedule');
  const words = useTranslations('Examinations');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const params = useSearchParams();
  const asked = params.get('view') as View;
  const view = views.includes(asked) ? asked : 'list';
  const query = scheduleQueryOf((key) => params.get(key), today);
  const schedule = useExamSchedule(query);
  const exams = useExamOverview().data?.exams ?? [];
  const options = useExamOptions().data;
  const set = (change: Record<string, string | undefined>) => {
    const address = new URL(window.location.href);
    for (const [key, value] of Object.entries(change)) {
      if (value) address.searchParams.set(key, value);
      else address.searchParams.delete(key);
    }
    window.history.replaceState(null, '', address);
  };
  const named = (rows: readonly { id: string; name: Parameters<typeof localized>[0] }[] = []) =>
    rows.map(({ id, name }) => ({ value: id, label: localized(name) }));
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('about')}
        action={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Segmented<View>
              label={t('view')}
              value={view}
              onValueChange={(next) => set({ view: next === 'list' ? undefined : next })}
              options={views.map((value) => ({ value, label: t(`views.${value}`) }))}
            />
            <PrintButton />
          </div>
        }
      />
      <Card className="wide-sheet print:border-0 print:shadow-none">
        <div className="print:hidden">
          <ListToolbar
            filters={[
              {
                key: 'examId',
                label: words('exam'),
                all: words('allExams'),
                options: named(exams),
              },
              {
                key: 'classId',
                label: words('class'),
                all: admin('allClasses'),
                options: named(options?.classes),
              },
              {
                key: 'shiftId',
                label: t('shift'),
                all: t('allShifts'),
                options: named(options?.shifts),
              },
              { key: 'from', label: t('from'), kind: 'day', later: true },
              { key: 'to', label: t('to'), kind: 'day', later: true },
            ]}
            values={{ ...query }}
            onChange={(key, value) => set({ [key]: value })}
            onClear={
              keys.some((key) => params.get(key))
                ? () => set(Object.fromEntries(keys.map((key) => [key, undefined])))
                : undefined
            }
          />
        </div>
        <PrintHead title={t('title')} facts={[dates.range(query.from, query.to)]} today={today} />
        <QueryView query={schedule} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(items) => (
            <div aria-busy={schedule.isPlaceholderData} className="aria-busy:opacity-60">
              {view === 'calendar' ? (
                <Calendar items={items} from={query.from} today={today} show={set} />
              ) : items.length === 0 ? (
                <StateMessage icon={CalendarX2} title={t('none')} description={t('noneBody')} />
              ) : view === 'timetable' ? (
                <Timetable items={items} />
              ) : (
                <DayList items={items} />
              )}
            </div>
          )}
        </QueryView>
      </Card>
    </>
  );
}

function DayList({ items }: { items: readonly ExamScheduleItem[] }) {
  const dates = useDates();
  return (
    <ol>
      {daysOf(items).map((date) => (
        <li key={date} className="break-inside-avoid border-b border-line last:border-b-0">
          <h2 className="bg-canvas px-4 py-2 font-semibold md:px-6">{dates.date(date)}</h2>
          <ul className="divide-y divide-line">
            {items
              .filter((item) => item.date === date)
              .map((item) => (
                <li key={`${item.exam.id}-${item.sessionId}`} className="px-4 py-3 md:px-6">
                  <SessionLine item={item} withDate={false} />
                </li>
              ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Calendar({
  items,
  from,
  today,
  show,
}: {
  items: readonly ExamScheduleItem[];
  from: string;
  today: string;
  show: (change: Record<string, string | undefined>) => void;
}) {
  const t = useTranslations('Examinations.schedule');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const { weekStartsOn } = useWorkspace().institution;
  // Opens on the month of the first sitting that is still ahead.
  const [month, setMonth] = useState(() =>
    (items.find(({ date }) => date >= today)?.date ?? items.at(-1)?.date ?? from).slice(0, 7),
  );
  const [chosen, setChosen] = useState<string | undefined>();
  const first = `${month}-01`;
  const monthEnd = addDays(addDays(first, 31).slice(0, 7) + '-01', -1);
  const move = (next: string) => {
    setMonth(next.slice(0, 7));
    setChosen(undefined);
    const start = `${next.slice(0, 7)}-01`;
    // The list only holds the days that were asked for, so the days follow the month.
    show({ from: start, to: addDays(start, 41) });
  };
  const grid = daysBetween(
    weekStart(first, weekStartsOn),
    addDays(weekStart(monthEnd, weekStartsOn), 6),
  );
  const on = (date: string) => items.filter((item) => item.date === date);
  const title = format.dateTime(new Date(`${first}T12:00:00Z`), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <div>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 md:px-6 print:hidden">
        <IconButton label={t('monthBefore')} onClick={() => move(addDays(first, -1))}>
          <ChevronLeft aria-hidden />
        </IconButton>
        <p aria-live="polite" className="font-semibold">
          {title}
        </p>
        <IconButton label={t('monthAfter')} onClick={() => move(addDays(monthEnd, 1))}>
          <ChevronRight aria-hidden />
        </IconButton>
      </div>
      <MonthView
        month={month}
        today={today}
        caption={title}
        value={chosen}
        onDay={setChosen}
        days={grid.map((date) => ({
          date,
          open: true,
          facts: on(date).map((item) => ({
            key: `${item.exam.id}-${item.sessionId}`,
            text: `${localized(item.subject.name)}, ${localized(item.class.name)}`,
            tone: item.published ? ('strong' as const) : ('plain' as const),
          })),
        }))}
      />
      {chosen ? (
        <section aria-live="polite" className="border-t border-line-strong">
          <h2 className="bg-canvas px-4 py-2 font-semibold md:px-6">{dates.date(chosen)}</h2>
          {on(chosen).length === 0 ? (
            <p className="px-4 py-4 text-ink-secondary md:px-6">{t('noneThatDay')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {on(chosen).map((item) => (
                <li key={`${item.exam.id}-${item.sessionId}`} className="px-4 py-3 md:px-6">
                  <SessionLine item={item} withDate={false} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

/** Days down, classes across, the way schools hang it on the wall. */
function Timetable({ items }: { items: readonly ExamScheduleItem[] }) {
  const t = useTranslations('Examinations.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const classes = [...new Map(items.map((item) => [item.class.id, item.class])).values()];
  return (
    <div
      data-scrolls-sideways
      className="overflow-x-auto print:overflow-visible"
      // Reachable by keyboard, because it scrolls sideways on a narrow screen.
      tabIndex={0}
      role="region"
      aria-label={t('title')}
    >
      <table className="w-full min-w-md border-collapse text-left text-label">
        <caption className="sr-only">{t('title')}</caption>
        <thead>
          <tr className="border-b border-line-strong">
            <th scope="col" className="px-4 py-2 font-semibold">
              {t('date')}
            </th>
            {classes.map((row) => (
              <th key={row.id} scope="col" className="px-3 py-2 font-semibold">
                {localized(row.name)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {daysOf(items).map((date) => (
            <tr key={date} className="break-inside-avoid border-b border-line align-top">
              <th scope="row" className="px-4 py-2 font-semibold whitespace-nowrap">
                {dates.date(date)}
              </th>
              {classes.map((row) => (
                <td key={row.id} className="px-3 py-2">
                  {items
                    .filter((item) => item.date === date && item.class.id === row.id)
                    .map((item) => (
                      <p key={`${item.exam.id}-${item.sessionId}`} className="mb-1 last:mb-0">
                        <span className="font-semibold">{localized(item.subject.name)}</span>
                        <span className="block text-ink-secondary">
                          {dates.hours(item.startsAt, item.endsAt)}
                        </span>
                        <span className="block text-ink-secondary">
                          {item.sections.map(({ name }) => localized(name)).join('; ')}
                          {item.published ? '' : ` · ${t('draftOnly')}`}
                        </span>
                      </p>
                    ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
