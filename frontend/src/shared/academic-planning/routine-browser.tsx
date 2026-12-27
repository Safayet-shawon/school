'use client';

import { CalendarRange } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AcademicReference, Schedule } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { useDates } from '@/shared/forms/use-dates';
import { ListToolbar, type ListFilterDefinition } from '@/shared/records/list-tools';
import type { Lookup } from '@/shared/records/reference';
import { useUrlList } from '@/shared/records/use-url-list';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';
import { DateSteps } from './date-steps';
import type { ScheduleSpan } from './dates';
import { isNarrow, routineKeys, routineView } from './first-view';
import type { Known } from './lesson-card';
import { SectionsDay, SectionsWeek } from './many-sections';
import { MonthView } from './month-view';
import { PrintButton, PrintHead } from './print-parts';
import { useSchedule } from './queries';
import { DayList, WeekView } from './week-view';

/** The published routine of any part of the school, by day, week or month. */
export function RoutineBrowser() {
  return (
    <WithReference>
      {(reference, lookup) => <Browser reference={reference} lookup={lookup} />}
    </WithReference>
  );
}

const addressKeys = [...routineKeys, 'view', 'date'] as const;

function Browser({ reference, lookup }: { reference: AcademicReference; lookup: Lookup }) {
  const t = useTranslations('Planning.routines');
  const words = useTranslations('Planning.schedule');
  const common = useTranslations('Common');
  const admin = useTranslations('Admin.common');
  const { weekStartsOn } = useWorkspace().institution;
  const { values, setValue } = useUrlList(addressKeys);
  const { today } = reference;
  const { day, span, query } = routineView(values, today, weekStartsOn);
  const schedule = useSchedule(query);
  const narrow = isNarrow(values);

  const inScope = (item: {
    yearId?: string;
    classId?: string;
    shiftId?: string;
    campusId?: string;
  }) =>
    item.yearId === reference.activeYearId &&
    (!values.classId || item.classId === values.classId) &&
    (!values.shiftId || item.shiftId === values.shiftId) &&
    (!values.campusId || item.campusId === values.campusId);
  const all: (ListFilterDefinition & { later?: boolean })[] = [
    {
      key: 'shiftId',
      label: t('shift'),
      all: admin('allShifts'),
      options: lookup.options('shifts'),
    },
    {
      key: 'classId',
      label: t('class'),
      all: admin('allClasses'),
      options: lookup.options('classes'),
    },
    {
      key: 'sectionId',
      label: t('section'),
      all: t('allSections'),
      options: lookup.options('sections', { keep: values.sectionId, where: inScope }),
    },
    {
      key: 'teacherId',
      label: t('teacher'),
      all: t('allTeachers'),
      options: lookup.options('teachers', { keep: values.teacherId }),
    },
    {
      key: 'campusId',
      label: t('campus'),
      all: admin('allCampuses'),
      options: lookup.options('campuses'),
      later: true,
    },
    {
      key: 'roomId',
      label: t('room'),
      all: t('allRooms'),
      options: lookup.options('rooms', { keep: values.roomId }),
      later: true,
    },
  ];
  // Whoever may not see a list of teachers is not offered an empty one.
  const filters = all.filter((filter) => (filter.options?.length ?? 0) > 0 || values[filter.key]);
  const chosen = routineKeys.map((key) => lookup.name(values[key])).filter(Boolean);
  const title = chosen.length > 0 ? chosen.join(', ') : t('everything');
  const known: Known[] = [
    ...(values.sectionId ? (['section'] as const) : []),
    ...(values.teacherId ? (['teacher'] as const) : []),
    ...(values.roomId ? (['room'] as const) : []),
  ];

  return (
    <Card className="wide-sheet overflow-hidden print:border-0 print:shadow-none">
      <div className="print:hidden">
        <ListToolbar
          filters={filters}
          values={values}
          onChange={(key, value) => {
            setValue(key, value);
            // A section of another class can no longer be the one chosen.
            if (key === 'classId' || key === 'shiftId' || key === 'campusId') {
              setValue('sectionId', undefined);
            }
          }}
          onClear={
            chosen.length > 0
              ? () => routineKeys.forEach((key) => setValue(key, undefined))
              : undefined
          }
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-6 print:hidden">
        <DateSteps
          span={span}
          day={day}
          today={today}
          weekStartsOn={weekStartsOn}
          onChange={(next) => setValue('date', next === today ? undefined : next)}
        />
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full max-sm:justify-between">
          <Segmented<ScheduleSpan>
            label={t('view')}
            value={span}
            onValueChange={(next) => setValue('view', next)}
            options={[
              { value: 'day', label: t('day') },
              { value: 'week', label: t('week') },
              { value: 'month', label: t('month') },
            ]}
          />
          <PrintButton />
        </div>
      </div>
      <RoutinePrintHead title={title} reference={reference} query={query} lookup={lookup} />
      <div className={cn('transition-opacity', schedule.isPlaceholderData && 'opacity-60')}>
        <QueryView query={schedule} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(data) => (
            <Views
              schedule={data}
              span={span}
              narrow={narrow}
              known={known}
              day={day}
              today={today}
              caption={t('routineOf', { name: title })}
              shiftName={(id) => lookup.name(id)}
              onSection={(id) => {
                setValue('sectionId', id);
                setValue('view', 'week');
              }}
              onDay={(date) => {
                setValue('date', date);
                setValue('view', 'day');
              }}
            />
          )}
        </QueryView>
      </div>
      <p className="sr-only" aria-live="polite">
        {schedule.data && !schedule.isPlaceholderData
          ? words('lessons', {
              count: schedule.data.days.reduce((sum, item) => sum + item.lessons.length, 0),
            })
          : ''}
      </p>
    </Card>
  );
}

function RoutinePrintHead({
  title,
  reference,
  query,
  lookup,
}: {
  title: string;
  reference: AcademicReference;
  query: { from: string; to: string };
  lookup: Lookup;
}) {
  const t = useTranslations('Planning.routines');
  const dates = useDates();
  return (
    <PrintHead
      title={t('routineOf', { name: title })}
      facts={[lookup.name(reference.activeYearId), dates.range(query.from, query.to)]}
      today={reference.today}
    />
  );
}

interface ViewsProps {
  schedule: Schedule;
  span: ScheduleSpan;
  narrow: boolean;
  known: readonly Known[];
  day: string;
  today: string;
  caption: string;
  shiftName: (id: string) => string;
  onSection: (id: string) => void;
  onDay: (date: string) => void;
}

function Views(props: ViewsProps) {
  const { schedule, span, narrow, known, day, today, caption, shiftName, onSection, onDay } = props;
  const t = useTranslations('Planning.routines');
  const words = useTranslations('Planning.schedule');
  const format = useFormat();
  const localized = useLocalized();
  const first = schedule.days[0];
  if (span === 'month') {
    return (
      <MonthView
        month={day.slice(0, 7)}
        today={today}
        caption={`${caption}, ${format.dateTime(new Date(`${day}T12:00:00Z`), { month: 'long', year: 'numeric', timeZone: 'UTC' })}`}
        onDay={onDay}
        days={schedule.days.map((item) => {
          const planned = item.lessons.filter((lesson) => lesson.state === 'planned');
          const covers = planned.filter((lesson) => lesson.cover).length;
          return {
            date: item.date,
            open: item.open,
            facts: [
              ...item.events.map((event) => ({ key: event.id, text: localized(event.title) })),
              ...(planned.length > 0
                ? [
                    {
                      key: 'lessons',
                      text: words('lessons', { count: planned.length }),
                      tone: 'strong' as const,
                    },
                  ]
                : []),
              ...(covers > 0
                ? [
                    {
                      key: 'covers',
                      text: words('covers', { count: covers }),
                      tone: 'warning' as const,
                    },
                  ]
                : []),
            ],
          };
        })}
      />
    );
  }
  if (schedule.days.every((item) => item.lessons.length === 0)) {
    const events = schedule.days.flatMap((item) => item.events);
    const closed = schedule.days.every((item) => !item.open);
    return (
      <StateMessage
        icon={CalendarRange}
        title={closed ? words('closed') : t('empty')}
        description={
          events.length > 0
            ? [...new Set(events.map((event) => localized(event.title)))].join(', ')
            : closed
              ? undefined
              : t('emptyBody')
        }
      />
    );
  }
  if (span === 'day' && first) {
    return narrow ? (
      <DayList day={first} known={known} />
    ) : (
      <SectionsDay day={first} caption={caption} shiftName={shiftName} onSection={onSection} />
    );
  }
  return narrow ? (
    <WeekView schedule={schedule} today={today} caption={caption} known={known} />
  ) : (
    <SectionsWeek
      schedule={schedule}
      caption={caption}
      shiftName={shiftName}
      onSection={onSection}
    />
  );
}
