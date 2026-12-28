'use client';

import { CalendarClock, DoorOpen, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { OwnSchoolDay, ScheduledLesson } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Skeleton } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '../forms/use-dates';
import { QueryView } from '../shell/query-view';
import { minutesUntil, useSchoolNow } from '../teaching/use-school-now';
import { useOwnRoutine } from './queries';
import { firstRanges } from './ranges';
import { useWho } from './who';

const endOf = (lesson: ScheduledLesson) => Date.parse(`${lesson.date}T${lesson.endsAt}:00+06:00`);

/** Where to be now, or next, with the one button that shows the rest of the day. */
export function NextLesson({ day, readAt }: { day: OwnSchoolDay; readAt: number }) {
  const common = useTranslations('Common');
  const query = useOwnRoutine(firstRanges.nextLessons(day.date));
  return (
    <QueryView
      query={query}
      loading={
        <div role="status" aria-label={common('loading')}>
          <Skeleton className="h-48 rounded-card" />
        </div>
      }
    >
      {(schedule) => (
        <Next
          day={day}
          readAt={readAt}
          lessons={schedule.days.flatMap(({ lessons }) =>
            lessons.filter(({ state }) => state === 'planned'),
          )}
        />
      )}
    </QueryView>
  );
}

function Next({
  day,
  readAt,
  lessons,
}: {
  day: OwnSchoolDay;
  readAt: number;
  lessons: readonly ScheduledLesson[];
}) {
  const t = useTranslations('Portal.next');
  const own = useTranslations('Planning.own');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  const { base } = useWho();
  const now = useSchoolNow(day.now, readAt);
  const next = lessons.find((lesson) => endOf(lesson) > now);
  if (!next) {
    return (
      <Field>
        <h2 id="next-lesson" className="text-heading font-semibold">
          {t('none')}
        </h2>
        <p className="text-signature-ink">{t('noneBody')}</p>
      </Field>
    );
  }
  const isToday = next.date === day.date;
  const until = minutesUntil(now, next.date, next.startsAt);
  const running = isToday && until === 0;
  const teacher = next.cover?.teacher ?? next.teacher;
  return (
    <Field>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="next-lesson" className="text-label font-medium text-signature-ink">
          {t(running ? 'running' : 'title')}
        </h2>
        {isToday ? (
          <p className="rounded-control bg-signature-raised px-3 py-1.5 text-label font-semibold tabular-nums">
            {running
              ? own('endsIn', { count: minutesUntil(now, next.date, next.endsAt) })
              : own('startsIn', { count: until })}
          </p>
        ) : null}
      </div>
      <p className="mt-1 text-title font-semibold break-words">{localized(next.subject.name)}</p>
      <p className="text-signature-ink">
        {isToday
          ? null
          : `${format.dateTime(new Date(`${next.date}T12:00:00Z`), 'weekday', { timeZone: 'UTC' })} · `}
        {dates.hours(next.startsAt, next.endsAt)}
      </p>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1.5 text-label text-signature-ink">
        <li className="flex items-center gap-2">
          <UserRound className="size-4.5 shrink-0" aria-hidden />
          {teacher
            ? next.cover
              ? words('cover', { teacher: localized(teacher.name) })
              : localized(teacher.name)
            : words('noTeacher')}
        </li>
        <li className="flex items-center gap-2">
          <DoorOpen className="size-4.5 shrink-0" aria-hidden />
          {next.room ? localized(next.room.name) : words('noRoom')}
        </li>
      </ul>
      <Button asChild variant="inverse" size="lg" className="mt-5 max-sm:w-full">
        <Link href={`${base}/routine`}>
          <CalendarClock aria-hidden />
          {t('open')}
        </Link>
      </Button>
    </Field>
  );
}

function Field({ children }: { children: ReactNode }) {
  return (
    <section
      aria-labelledby="next-lesson"
      className="meridian-field on-signature rounded-card px-5 py-5 text-white [--sun-x:92%] [--sun-y:-20%] md:px-6"
    >
      {children}
    </section>
  );
}
