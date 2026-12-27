'use client';

import { BookOpenCheck, ClipboardCheck, DoorOpen, NotebookPen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { TeachingDay } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { minutesUntil, useSchoolNow } from '@/shared/teaching/use-school-now';

/** The one thing that matters most, with the one button that leads there. */
export function NextClass({ day, readAt }: { day: TeachingDay; readAt: number }) {
  const t = useTranslations('Teaching.day');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  const now = useSchoolNow(day.now, readAt);
  const { next } = day;
  if (!next) {
    return (
      <Field>
        <h2 id="next-class" className="text-heading font-semibold">
          {t('noneAhead')}
        </h2>
        <p className="text-signature-ink">{t('noneAheadBody')}</p>
      </Field>
    );
  }
  const { lesson, attendance, preparation } = next;
  const isToday = lesson.date === day.date;
  const until = minutesUntil(now, lesson.date, lesson.startsAt);
  const running = next.stage === 'current' || (isToday && until === 0);
  const count = running ? minutesUntil(now, lesson.date, lesson.endsAt) : until;
  const attendanceText = !attendance
    ? t('attendance_none')
    : attendance.state === 'submitted'
      ? t('attendance_submitted')
      : attendance.state === 'draft'
        ? t('attendance_draft')
        : t(attendance.maySubmit ? 'attendance_open' : 'attendance_later');
  return (
    <Field>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="next-class" className="text-label font-medium text-signature-ink">
          {t(running ? 'running' : 'next')}
        </h2>
        {isToday ? (
          <p className="rounded-control bg-signature-raised px-3 py-1.5 text-label font-semibold tabular-nums">
            {t(running ? 'endsIn' : 'startsIn', { count })}
          </p>
        ) : null}
      </div>
      <p className="mt-1 text-title font-semibold break-words">
        {localized(lesson.subject.name)}, {localized(lesson.section.name)}
      </p>
      <p className="text-signature-ink">
        {isToday
          ? null
          : `${format.dateTime(new Date(`${lesson.date}T12:00:00Z`), 'weekday', { timeZone: 'UTC' })} · `}
        {dates.hours(lesson.startsAt, lesson.endsAt)} ·{' '}
        {lesson.room ? localized(lesson.room.name) : words('noRoom')}
      </p>
      {lesson.cover && lesson.teacher ? (
        <p className="mt-1 font-semibold">
          {words('coverFor', { teacher: localized(lesson.teacher.name) })}
        </p>
      ) : null}
      <ul className="mt-3 grid gap-1.5 text-label text-signature-ink sm:flex sm:flex-wrap sm:gap-x-6">
        <li className="flex items-center gap-2">
          <ClipboardCheck className="size-4.5 shrink-0" aria-hidden />
          {attendanceText}
        </li>
        <li className="flex items-center gap-2">
          <BookOpenCheck className="size-4.5 shrink-0" aria-hidden />
          {t(`plan_${preparation}`)}
        </li>
      </ul>
      <div className="mt-5 flex flex-wrap gap-2.5">
        {next.mayOpen ? (
          <Button asChild variant="inverse" size="lg" className="max-sm:w-full">
            <Link href={`/teacher/classroom/${lesson.id}`}>
              <DoorOpen aria-hidden />
              {t('openClassroom')}
            </Link>
          </Button>
        ) : null}
        {attendance && attendance.state !== 'submitted' && attendance.maySubmit ? (
          <Button
            asChild
            variant="ghost"
            size="lg"
            className="border border-signature-line text-white hover:bg-signature-raised hover:text-white max-sm:w-full"
          >
            <Link href={`/teacher/attendance/${lesson.id}`}>
              <ClipboardCheck aria-hidden />
              {t(attendance.state === 'draft' ? 'goOnAttendance' : 'takeAttendance')}
            </Link>
          </Button>
        ) : null}
        {preparation === 'none' && next.mine ? (
          <Button
            asChild
            variant="ghost"
            size="lg"
            className="text-white hover:bg-signature-raised hover:text-white max-sm:hidden"
          >
            <Link href="/teacher/planning">
              <NotebookPen aria-hidden />
              {t('planLesson')}
            </Link>
          </Button>
        ) : null}
      </div>
    </Field>
  );
}

function Field({ children }: { children: React.ReactNode }) {
  return (
    <section
      aria-labelledby="next-class"
      className="meridian-field on-signature rounded-card px-5 py-5 text-white [--sun-x:92%] [--sun-y:-20%] md:px-6"
    >
      {children}
    </section>
  );
}
