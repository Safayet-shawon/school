'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { OwnSchoolDay } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { Segmented } from '@/design-system/components/tabs';
import { useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '../academic-planning/date-steps';
import { datesOf } from '../academic-planning/dates';
import { PrintButton, PrintHead } from '../academic-planning/print-parts';
import { DayList, WeekView } from '../academic-planning/week-view';
import { useDates } from '../forms/use-dates';
import { PageHeader } from '../records/page-header';
import { QueryView } from '../shell/query-view';
import { CardSkeleton, WithDay } from './parts';
import { useOwnRoutine } from './queries';
import { useStudentFacts } from './use-student-facts';

type Span = 'day' | 'week';

/** The published routine with substitutes and closed days, for one day or for a week. */
export function RoutinePage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.routine');
  return (
    <>
      <PageHeader title={shell('nav_own_routine')} description={t('about')} />
      <WithDay>{(day) => <Routine day={day} />}</WithDay>
    </>
  );
}

function Routine({ day: { date: today } }: { day: OwnSchoolDay }) {
  const t = useTranslations('Planning.routines');
  const shell = useTranslations('Shell');
  const dates = useDates();
  const { weekStartsOn } = useWorkspace().institution;
  const { name, place } = useStudentFacts();
  const [span, setSpan] = useState<Span>('day');
  const [day, setDay] = useState(today);
  // A day is read with its week, so stepping through a week asks only once.
  const range = datesOf('week', day, weekStartsOn);
  const query = useOwnRoutine(range);
  const title = shell('nav_own_routine');
  return (
    <Card className="wide-sheet overflow-hidden print:border-0 print:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 md:px-6 print:hidden">
        <Segmented<Span>
          label={t('view')}
          value={span}
          onValueChange={setSpan}
          options={[
            { value: 'day', label: t('day') },
            { value: 'week', label: t('week') },
          ]}
        />
        <DateSteps
          span={span}
          day={day}
          today={today}
          weekStartsOn={weekStartsOn}
          onChange={setDay}
        />
        <div className="max-sm:hidden">
          <PrintButton />
        </div>
      </div>
      <PrintHead
        title={name ? `${title}: ${name}` : title}
        facts={[place, dates.range(range.from, range.to)]}
        today={today}
      />
      <QueryView query={query} loading={<CardSkeleton rows={6} />}>
        {(schedule) =>
          span === 'week' ? (
            <WeekView
              key={range.from}
              schedule={schedule}
              today={today}
              caption={`${title}, ${dates.range(range.from, range.to)}`}
              known={['section']}
            />
          ) : (
            <DayList day={schedule.days.find(({ date }) => date === day)!} known={['section']} />
          )
        }
      </QueryView>
    </Card>
  );
}
