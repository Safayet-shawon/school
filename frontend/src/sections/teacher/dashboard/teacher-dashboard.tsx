'use client';

import { CalendarOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { TeachingDay } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, Skeleton, SkeletonRows } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { useReferenceQuery } from '@/shared/records/reference';
import { QueryView } from '@/shared/shell/query-view';
import { useTeachingDay } from '@/shared/teaching/queries';
import { DayTimeline } from './day-timeline';
import { NextClass } from './next-class';
import { TaskList } from './task-list';

/** What a teacher needs between two bells: where to be next, and what is still open. */
export function TeacherDashboard() {
  const t = useTranslations('Teaching.day');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const { session } = useWorkspace();
  const query = useTeachingDay();
  return (
    <>
      <div className="mb-4">
        <Text as="h1" variant="title">
          {t('hello', { name: localized(session.user.name) })}
        </Text>
        <p className="min-h-6 text-ink-secondary">
          {query.data
            ? format.dateTime(new Date(`${query.data.date}T12:00:00Z`), 'fullDate', {
                timeZone: 'UTC',
              })
            : null}
        </p>
      </div>
      <QueryView
        query={query}
        loading={
          <div className="grid gap-4" role="status" aria-label={common('loading')}>
            <Skeleton className="h-52 rounded-card" />
            <Card>
              <SkeletonRows rows={5} label={common('loading')} />
            </Card>
          </div>
        }
      >
        {(day) => <Day day={day} readAt={query.dataUpdatedAt} />}
      </QueryView>
    </>
  );
}

function Day({ day, readAt }: { day: TeachingDay; readAt: number }) {
  const t = useTranslations('Teaching.day');
  const localized = useLocalized();
  const reference = useReferenceQuery().data;
  const shifts = new Map(reference?.shifts.map((shift) => [shift.id, localized(shift.name)]));
  return (
    <div className="grid grid-cols-1 gap-4">
      {day.events.map((event) => (
        <Alert key={event.id} tone={day.open ? 'info' : 'warning'} title={localized(event.title)}>
          {event.category === 'examination' ? t('examDay') : day.open ? null : t('closedBody')}
        </Alert>
      ))}
      <NextClass day={day} readAt={readAt} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr]">
        <div className="lg:col-start-2">
          <TaskList tasks={day.tasks} today={day.date} />
        </div>
        <Card
          aria-labelledby="today-classes"
          className="overflow-hidden lg:col-start-1 lg:row-span-2 lg:row-start-1"
        >
          <CardHeader title={t('today')} titleId="today-classes" />
          {day.slots.length === 0 ? (
            <div className="flex items-start gap-3 border-t border-line px-4 py-6 md:px-6">
              <CalendarOff className="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden />
              <p className="text-ink-secondary">{t(day.open ? 'noClasses' : 'closed')}</p>
            </div>
          ) : (
            <DayTimeline slots={day.slots} shifts={shifts} />
          )}
        </Card>
        <Figures summary={day.summary} />
      </div>
    </div>
  );
}

function Figures({ summary }: { summary: TeachingDay['summary'] }) {
  const t = useTranslations('Teaching.day');
  const format = useFormat();
  return (
    <Card aria-labelledby="today-figures">
      <CardHeader title={t('figures')} titleId="today-figures" />
      <dl className="divide-y divide-line border-t border-line">
        {(['lessons', 'completed', 'pendingAttendance', 'covers', 'upcoming'] as const).map(
          (key) => (
            <div key={key} className="flex justify-between gap-4 px-4 py-2.5 md:px-6">
              <dt className="text-ink-secondary">{t(`figure_${key}`)}</dt>
              <dd className="font-semibold tabular-nums">{format.number(summary[key])}</dd>
            </div>
          ),
        )}
      </dl>
    </Card>
  );
}
