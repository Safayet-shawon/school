'use client';

import { ChevronRight, Coffee, NotebookPen, Replace } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { TeachingLesson, TeachingSlot } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { RegisterBadge } from '@/shared/attendance/status';
import { useDates } from '@/shared/forms/use-dates';

/** The day from the first bell to the last, with the free periods in between. */
export function DayTimeline({
  slots,
  shifts,
}: {
  slots: readonly TeachingSlot[];
  shifts: ReadonlyMap<string, string>;
}) {
  const t = useTranslations('Teaching.day');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <ol className="border-t border-line">
      {slots.map((slot) => {
        const [item] = slot.lessons;
        const time = (
          <p className="w-17 shrink-0 text-label leading-5 text-ink-secondary tabular-nums bn:w-21">
            <span className="block font-semibold text-ink">{dates.clock(slot.startsAt)}</span>
            {dates.clock(slot.endsAt)}
          </p>
        );
        return (
          <li
            key={`${slot.kind} ${slot.startsAt} ${item?.lesson.id ?? ''}`}
            className="border-b border-line last:border-b-0"
          >
            {item ? (
              <Lesson item={item} time={time} shift={shifts.get(item.lesson.shiftId)} />
            ) : (
              <div className="flex items-center gap-3 bg-canvas px-4 py-2.5 md:px-6">
                {time}
                <p className="flex items-center gap-2 text-label text-ink-secondary">
                  {slot.kind === 'free' ? (
                    t('free')
                  ) : (
                    <>
                      <Coffee className="size-4 shrink-0" aria-hidden />
                      {localized(slot.name)}
                    </>
                  )}
                </p>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Lesson({
  item,
  time,
  shift,
}: {
  item: TeachingLesson;
  time: React.ReactNode;
  shift: string | undefined;
}) {
  const t = useTranslations('Teaching.day');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const { lesson, mine, stage, attendance, record } = item;
  const paused = stage === 'paused';
  const quiet = paused || !mine;
  const body = (
    <>
      {time}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn('font-semibold', paused && 'line-through')}>
            {localized(lesson.subject.name)}, {localized(lesson.section.name)}
          </span>
          {stage === 'current' ? <Badge tone="info">{words('now')}</Badge> : null}
        </span>
        <span className="block text-label text-ink-secondary">
          {[
            localized(lesson.period.name),
            lesson.room ? localized(lesson.room.name) : words('noRoom'),
            shift,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {lesson.cover ? (
          <span className="mt-0.5 flex items-center gap-1.5 text-label font-semibold text-warning">
            <Replace className="size-4 shrink-0" aria-hidden />
            {mine && lesson.teacher
              ? words('coverFor', { teacher: localized(lesson.teacher.name) })
              : words('coveredBy', { teacher: localized(lesson.cover.teacher.name) })}
          </span>
        ) : null}
        {paused ? (
          <span className="block text-label text-ink-secondary">{words('paused')}</span>
        ) : (
          <span className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden">
            {attendance && mine ? (
              <>
                <span className="sr-only">{t('attendance')}: </span>
                <RegisterBadge register={attendance} />
              </>
            ) : null}
            {mine && stage === 'finished' ? (
              <Badge tone={record === 'completed' ? 'success' : 'warning'} icon={NotebookPen}>
                {t(record === 'completed' ? 'recorded' : 'notRecorded')}
              </Badge>
            ) : null}
          </span>
        )}
      </span>
    </>
  );
  const styles = cn(
    'flex items-start gap-3 px-4 py-3.5 md:px-6',
    stage === 'current' && 'bg-primary-soft',
    quiet && 'text-ink-secondary',
  );
  return item.mayOpen && mine && !paused ? (
    <Link
      href={`/teacher/classroom/${lesson.id}`}
      className={cn(styles, 'transition-colors hover:bg-canvas focus-visible:-outline-offset-2')}
    >
      {body}
      <ChevronRight className="mt-0.5 size-4.5 shrink-0 text-ink-muted" aria-hidden />
    </Link>
  ) : (
    <div className={styles}>{body}</div>
  );
}
