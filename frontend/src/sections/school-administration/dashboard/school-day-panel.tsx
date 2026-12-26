'use client';

import { CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDigits, useFormat } from '@/i18n/use-format';
import { useState, type CSSProperties } from 'react';
import type { SchoolDay, UncoveredLesson } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Skeleton } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { ExitList } from '@/design-system/motion/exit-list';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { dayPosition, minutesIn } from './day-line';
import { useSchoolDay } from '@/shared/school-day';
import { whenOpened } from '@/design-system/lib/when-opened';

const CoverDialog = whenOpened(() => import('./cover-dialog').then((module) => module.CoverDialog));

/** The school day as a horizon, with the emblem's red sun standing at the present minute. */
export function SchoolDayPanel() {
  const t = useTranslations('Dashboard.day');
  const query = useSchoolDay();
  return (
    <section
      aria-label={t('title')}
      className="overflow-hidden rounded-panel border border-line bg-surface shadow-card"
    >
      <QueryView query={query} name={t('title')} loading={<PanelSkeleton />}>
        {(day) => (
          <>
            <Horizon day={day} />
            <UncoveredLessons day={day} />
          </>
        )}
      </QueryView>
    </section>
  );
}

function PanelSkeleton() {
  const common = useTranslations('Common');
  return (
    <div role="status" aria-label={common('loading')}>
      <div className="meridian-field h-32 [--sun-x:50%] [--sun-y:100%] md:h-52" />
      <div className="grid gap-4 p-4 md:grid-cols-3 md:p-6">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-12 md:h-26" />
        ))}
      </div>
    </div>
  );
}

function Horizon({ day }: { day: SchoolDay }) {
  const t = useTranslations('Dashboard.day');
  const format = useFormat();
  const localized = useLocalized();
  const { progress, current, minutesLeft, state } = dayPosition(day.periods, day.now);
  const time = (value: string) => format.dateTime(new Date(value), 'time');
  const covered = day.uncovered.length === 0;
  const counts = {
    running: format.number(day.lessonsRunning),
    total: format.number(day.lessonsScheduled),
  };
  const headline =
    state === 'before'
      ? t('beforeSchool')
      : state === 'after'
        ? t('afterSchool')
        : current
          ? t('nowIn', { period: localized(current.label) })
          : t('title');

  return (
    <div
      className="meridian-field relative flex min-h-32 flex-col justify-between gap-2 pt-4 text-white md:h-52 md:pt-6"
      style={{ '--sun-x': `${progress * 100}%`, '--sun-y': '100%' } as CSSProperties}
    >
      <div className="px-4 md:px-6">
        <h2 className="text-title font-semibold tracking-[-0.015em] bn:tracking-normal">
          {headline}
        </h2>
        {current ? (
          <p className="text-label text-signature-ink md:mt-1 md:text-body">
            {t('minutesLeft', { count: minutesLeft })}
            <span aria-hidden className="mx-2">
              ·
            </span>
            {covered ? t('allCovered', { total: counts.total }) : t('running', counts)}
          </p>
        ) : null}
      </div>

      <ol aria-label={t('timeline')} className="flex">
        {day.periods.map((period) => {
          const isCurrent = period === current;
          const past = !isCurrent && new Date(period.endsAt) <= new Date(day.now);
          return (
            <li
              key={period.id}
              aria-current={isCurrent ? 'time' : undefined}
              style={{ flexGrow: minutesIn(period) }}
              className={cn(
                'relative min-w-0 basis-0 border-l border-signature-line pt-2 pb-5 pl-2 first:border-l-0 md:pb-6 md:pl-3',
                isCurrent ? 'text-white' : past ? 'text-signature-ink/80' : 'text-signature-ink',
              )}
            >
              <span
                className={cn(
                  'sr-only text-caption',
                  // A short break is too narrow for its label until the panel is wide.
                  minutesIn(period) >= 40 && 'lg:not-sr-only lg:block',
                  minutesIn(period) >= 30 && 'xl:not-sr-only xl:block',
                )}
              >
                <span className={cn('block truncate', isCurrent && 'font-semibold')}>
                  {localized(period.label)}
                </span>
                <span className="block truncate tabular-nums">{time(period.startsAt)}</span>
              </span>
              <span className="block h-3 lg:hidden" />
              {isCurrent ? <span className="sr-only">{t('current')}</span> : null}
            </li>
          );
        })}
      </ol>

      <div aria-hidden className="absolute inset-x-0 bottom-0">
        <span className="absolute bottom-0 left-0 h-1 w-full bg-signature-line" />
        <span
          className="absolute bottom-0 left-0 h-1 bg-white"
          style={{ width: `${progress * 100}%` }}
        />
        <span
          className="absolute bottom-0.5 z-10 size-7 -translate-x-1/2 translate-y-1/2 rounded-full border-[5px] border-white bg-sun shadow-card"
          style={{ left: `clamp(1rem, ${progress * 100}%, calc(100% - 1rem))` }}
        />
      </div>
    </div>
  );
}

function UncoveredLessons({ day }: { day: SchoolDay }) {
  const t = useTranslations('Dashboard.day');
  const localized = useLocalized();
  const digits = useDigits();
  const mayAssign = useCan()('cover.assign');
  const [selected, setSelected] = useState<UncoveredLesson | null>(null);

  return (
    <div className="px-4 pt-5 pb-2 md:px-6 md:pt-6 md:pb-5">
      {day.uncovered.length === 0 ? (
        <p className="flex items-center gap-2 font-medium">
          <CircleCheck className="size-5 text-success" aria-hidden />
          {t('allSet')}
        </p>
      ) : (
        <h3 className="font-semibold">{t('uncovered', { count: day.uncovered.length })}</h3>
      )}
      <ExitList
        items={day.uncovered}
        getKey={(lesson) => lesson.id}
        className="mt-1 divide-y divide-line md:grid md:grid-cols-3 md:gap-6 md:divide-y-0"
        itemClassName="py-2"
        render={(lesson) => (
          <div className="flex items-center justify-between gap-3 md:flex-col md:items-start md:gap-3 xl:flex-row xl:items-center">
            <div className="min-w-0">
              <p className="font-medium">{localized(lesson.className)}</p>
              <p className="text-caption text-ink-secondary md:text-label">
                {localized(lesson.subject)}, {t('room', { room: digits(lesson.room) })}
              </p>
              <p className="text-caption text-ink-muted">
                {t('away', { teacher: localized(lesson.absentTeacher) })}
              </p>
            </div>
            {mayAssign ? (
              <Button
                variant="secondary"
                size="sm"
                aria-label={t('assignFor', { className: localized(lesson.className) })}
                onClick={() => setSelected(lesson)}
              >
                {t('assign')}
              </Button>
            ) : null}
          </div>
        )}
      />
      <CoverDialog
        open={selected !== null}
        lesson={selected}
        teachers={day.availableTeachers}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
