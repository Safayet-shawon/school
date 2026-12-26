'use client';

import { DoorOpen, Replace, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ScheduledLesson } from '@/api/types';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '@/shared/forms/use-dates';

/** What the page already says, so that a lesson need not repeat it. */
export type Known = 'section' | 'teacher' | 'room';

interface LessonCardProps {
  lesson: ScheduledLesson;
  known?: readonly Known[];
  /** Shown when the lesson does not keep the usual time of its row. */
  time?: boolean;
  /** The person whose routine this is. Tells "I cover" apart from "I am covered". */
  me?: string;
  className?: string;
}

/** One lesson: subject first, then who and where. A cover is a dated exception and says so. */
export function LessonCard({ lesson, known = [], time, me, className }: LessonCardProps) {
  const t = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const { cover } = lesson;
  const paused = lesson.state === 'paused';
  const away = Boolean(cover && me && cover.teacher.id !== me);
  const shows = (part: Known) => !known.includes(part);
  return (
    <div
      className={cn(
        'h-full rounded-control border-l-4 px-2.5 py-2 text-left text-label',
        cover ? 'border-warning bg-warning-soft' : 'border-primary bg-primary-soft',
        (paused || away) && 'border-line-strong bg-sunken text-ink-secondary',
        className,
      )}
    >
      {time ? (
        <p className="text-caption font-medium text-ink-secondary tabular-nums">
          {dates.hours(lesson.startsAt, lesson.endsAt)}
        </p>
      ) : null}
      <p className={cn('font-semibold break-words', paused && 'line-through')}>
        {localized(lesson.subject.name)}
      </p>
      {shows('section') ? <p className="font-medium">{localized(lesson.section.name)}</p> : null}
      {shows('teacher') && !cover ? (
        <Line icon={UserRound}>
          {lesson.teacher ? localized(lesson.teacher.name) : t('noTeacher')}
        </Line>
      ) : null}
      {cover ? (
        <Line icon={Replace} strong>
          {me === undefined || !lesson.teacher
            ? t('cover', { teacher: localized(cover.teacher.name) })
            : away
              ? t('coveredBy', { teacher: localized(cover.teacher.name) })
              : t('coverFor', { teacher: localized(lesson.teacher.name) })}
        </Line>
      ) : null}
      {shows('room') ? (
        <Line icon={DoorOpen}>{lesson.room ? localized(lesson.room.name) : t('noRoom')}</Line>
      ) : null}
      {paused ? <p className="text-caption">{t('paused')}</p> : null}
    </div>
  );
}

function Line({
  icon: Icon,
  strong,
  children,
}: {
  icon: typeof UserRound;
  strong?: boolean;
  children: React.ReactNode;
}) {
  return (
    <p
      className={cn(
        'flex items-start gap-1 text-caption break-words text-ink-secondary',
        strong && 'font-semibold text-warning',
      )}
    >
      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
