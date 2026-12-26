'use client';

import { BookOpenCheck, CalendarClock, NotebookPen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { OwnRoutine } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '@/shared/academic-planning/date-steps';
import { datesOf } from '@/shared/academic-planning/dates';
import { PrintButton, PrintHead } from '@/shared/academic-planning/print-parts';
import { useOwnRoutine } from '@/shared/academic-planning/queries';
import { WeekView } from '@/shared/academic-planning/week-view';
import { useDates } from '@/shared/forms/use-dates';
import { WithReference } from '@/shared/records/with-reference';
import { QueryView } from '@/shared/shell/query-view';

/** What a teacher looks at between two bells: where to be next, and the week around it. */
export function OwnRoutineView() {
  return (
    <WithReference>
      {(reference, lookup) => (
        <Own today={reference.today} year={lookup.name(reference.activeYearId)} />
      )}
    </WithReference>
  );
}

function Own({ today, year }: { today: string; year: string }) {
  const t = useTranslations('Planning.own');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const { institution, session } = useWorkspace();
  const { weekStartsOn } = institution;
  const [day, setDay] = useState(today);
  const range = datesOf('week', day, weekStartsOn);
  const query = useOwnRoutine(range);
  const name = localized(session.user.name);
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={7} label={common('loading')} />
        </Card>
      }
    >
      {(routine) => (
        <div className="grid grid-cols-1 gap-4">
          <NextClass routine={routine} today={today} />
          <Card className="wide-sheet overflow-hidden print:border-0 print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-6 print:hidden">
              <DateSteps
                span="week"
                day={day}
                today={today}
                weekStartsOn={weekStartsOn}
                onChange={setDay}
              />
              <PrintButton />
            </div>
            <PrintHead
              title={`${t('title')}: ${name}`}
              facts={[year, dates.range(range.from, range.to)]}
              today={today}
            />
            <div className={cn('transition-opacity', query.isPlaceholderData && 'opacity-60')}>
              <WeekView
                schedule={routine}
                today={today}
                caption={`${t('title')}, ${dates.range(range.from, range.to)}`}
                me={session.user.id}
                known={['teacher']}
                showFree
              />
            </div>
          </Card>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] print:hidden">
            <Teaches routine={routine} />
            <Workload routine={routine} />
          </div>
        </div>
      )}
    </QueryView>
  );
}

function NextClass({ routine, today }: { routine: OwnRoutine; today: string }) {
  const t = useTranslations('Planning.own');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  const { next } = routine;
  const at = (time: string) => Date.parse(`${next!.date}T${time}:00+06:00`);
  const now = Date.parse(routine.now);
  const running = next ? at(next.startsAt) <= now : false;
  const minutes = next
    ? Math.round(Math.abs((running ? at(next.endsAt) : at(next.startsAt)) - now) / 60_000)
    : 0;
  return (
    <section
      aria-labelledby="next-class"
      className="meridian-field on-signature flex flex-wrap items-center justify-between gap-5 rounded-card px-5 py-5 text-white [--sun-x:90%] [--sun-y:-30%] md:px-6 print:hidden"
    >
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="next-class" className="text-label font-medium text-signature-ink">
          {running ? t('running') : t('next')}
        </h2>
        {next ? (
          <>
            <p className="text-title font-semibold break-words">
              {localized(next.subject.name)}, {localized(next.section.name)}
            </p>
            <p className="text-signature-ink">
              {next.date === today
                ? null
                : `${format.dateTime(new Date(`${next.date}T12:00:00Z`), 'weekday', { timeZone: 'UTC' })} · `}
              {dates.hours(next.startsAt, next.endsAt)} ·{' '}
              {next.room ? localized(next.room.name) : words('noRoom')}
            </p>
            {next.cover && next.teacher ? (
              <p className="mt-1 font-semibold">
                {words('coverFor', { teacher: localized(next.teacher.name) })}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <p className="text-heading font-semibold">{t('noneAhead')}</p>
            <p className="text-signature-ink">{t('noneAheadBody')}</p>
          </>
        )}
      </div>
      {next && next.date === today ? (
        <p className="rounded-control bg-signature-raised px-4 py-2.5 font-semibold tabular-nums">
          {t(running ? 'endsIn' : 'startsIn', { count: minutes })}
        </p>
      ) : null}
    </section>
  );
}

function Teaches({ routine }: { routine: OwnRoutine }) {
  const t = useTranslations('Planning.own');
  const localized = useLocalized();
  const may = useCanAnywhere();
  return (
    <Card aria-labelledby="own-teaches">
      <CardHeader title={t('teaches')} titleId="own-teaches" />
      {routine.teaches.length === 0 ? (
        <p className="px-4 pb-5 text-ink-secondary md:px-6">{t('nothing')}</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {routine.teaches.map((item) => (
            <li
              key={`${item.section.id} ${item.subject.id}`}
              className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-3 md:px-6"
            >
              <p className="font-semibold">
                {localized(item.subject.name)}
                <span className="font-normal text-ink-secondary">
                  , {localized(item.section.name)}
                </span>
              </p>
              <p className="text-label text-ink-secondary">
                {t('perWeek', { count: item.lessons })}
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3 md:px-6">
        {may('planning.manage') ? (
          <Button asChild variant="secondary">
            <Link href="/teacher/planning">
              <NotebookPen aria-hidden />
              {t('plan')}
            </Link>
          </Button>
        ) : null}
        {may('curriculum.view') ? (
          <Button asChild variant="ghost">
            <Link href="/teacher/syllabus">
              <BookOpenCheck aria-hidden />
              {t('syllabus')}
            </Link>
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function Workload({ routine }: { routine: OwnRoutine }) {
  const t = useTranslations('Planning.own');
  const format = useFormat();
  const { workload } = routine;
  const facts = [
    [t('lessons'), format.number(workload.lessons)],
    [
      t('hours'),
      t('hoursValue', {
        hours: format.number(Math.floor(workload.minutes / 60)),
        minutes: format.number(workload.minutes % 60),
      }),
    ],
    [t('covers'), format.number(workload.covers)],
  ] as const;
  return (
    <Card aria-labelledby="own-workload">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <CalendarClock className="size-5 text-primary" aria-hidden />
            {t('workload')}
          </span>
        }
        titleId="own-workload"
      />
      <dl className="divide-y divide-line border-t border-line">
        {facts.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-4 py-3 md:px-6">
            <dt className="text-ink-secondary">{label}</dt>
            <dd className="text-right font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-line px-4 py-3 text-label text-ink-secondary md:px-6">
        {t('recommended', { count: format.number(workload.recommended) })}
        {workload.sample ? <span className="block text-ink-muted">{t('sample')}</span> : null}
      </p>
    </Card>
  );
}
