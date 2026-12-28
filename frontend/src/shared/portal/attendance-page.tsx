'use client';

import { CalendarCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { OwnAttendance, OwnSchoolDay } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { Select } from '@/design-system/components/select';
import { StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '../academic-planning/date-steps';
import { periodOf, type Span } from '../attendance/period';
import { TallyCounts } from '../attendance/tally';
import { useDates } from '../forms/use-dates';
import { PageHeader } from '../records/page-header';
import { QueryView } from '../shell/query-view';
import { AttendanceFigure, AttendanceLine, CountingRules } from './attendance-parts';
import { CardSkeleton, WithDay } from './parts';
import { useOwnAttendance } from './queries';

type Show = 'all' | 'missed';
const everySubject = '*';

/** Attendance from the submitted registers, with how the percentage came about. */
export function AttendancePage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.attendance');
  return (
    <>
      <PageHeader title={shell('nav_own_attendance')} description={t('about')} />
      <WithDay>{(day) => <Attendance day={day} />}</WithDay>
    </>
  );
}

function Attendance({ day: { date: today } }: { day: OwnSchoolDay }) {
  const t = useTranslations('Portal.attendance');
  const routines = useTranslations('Planning.routines');
  const { weekStartsOn } = useWorkspace().institution;
  const [span, setSpan] = useState<Span>('month');
  const [day, setDay] = useState(today);
  const [subjectId, setSubjectId] = useState(everySubject);
  const localized = useLocalized();
  const range = periodOf(span, day, weekStartsOn);
  const query = useOwnAttendance(subjectId === everySubject ? range : { ...range, subjectId });
  // The choice stays in the list while a time without that subject is open.
  const [names, setNames] = useState<Record<string, string>>({});
  const subjects = query.data?.subjects ?? [];
  const options = [
    { value: everySubject, label: t('everySubject') },
    ...subjects.map(({ id, name }) => ({ value: id, label: localized(name) })),
  ];
  if (!options.some(({ value }) => value === subjectId)) {
    options.push({ value: subjectId, label: names[subjectId] ?? t('chosenSubject') });
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented<Span>
          label={routines('view')}
          value={span}
          onValueChange={setSpan}
          options={[
            { value: 'week', label: routines('week') },
            { value: 'month', label: routines('month') },
          ]}
        />
        <DateSteps
          span={span}
          day={day}
          today={today}
          weekStartsOn={weekStartsOn}
          onChange={setDay}
        />
        <Select
          aria-label={t('subject')}
          value={subjectId}
          onValueChange={(value) => {
            setNames(Object.fromEntries(options.map((item) => [item.value, item.label])));
            setSubjectId(value);
          }}
          options={options}
          className="sm:w-64"
        />
      </div>
      <QueryView query={query} loading={<CardSkeleton rows={6} />}>
        {(attendance) => <Answer attendance={attendance} />}
      </QueryView>
    </div>
  );
}

function Answer({ attendance }: { attendance: OwnAttendance }) {
  const t = useTranslations('Portal.attendance');
  const dates = useDates();
  const [show, setShow] = useState<Show>('all');
  const { tally, basis, rules, records } = attendance;
  const missed = records.filter(({ status, leftAt }) => status !== 'present' || leftAt);
  const rows = show === 'all' ? records : missed;
  const days = Map.groupBy(rows, (row) => row.date);
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card className="grid gap-5 px-4 py-5 md:px-6">
        <AttendanceFigure tally={tally} basis={basis} rules={rules} />
        {tally.counted > 0 ? <TallyCounts tally={tally} /> : null}
        <div>
          <h2 className="mb-1.5 font-semibold">{t('how')}</h2>
          <CountingRules basis={basis} rules={rules} />
        </div>
      </Card>
      <Card aria-labelledby="attendance-records">
        <CardHeader
          titleId="attendance-records"
          title={t('records')}
          description={dates.range(attendance.from, attendance.to)}
          action={
            <Segmented<Show>
              label={t('records')}
              value={show}
              onValueChange={setShow}
              options={[
                { value: 'all', label: t('all', { count: records.length }) },
                { value: 'missed', label: t('missed', { count: missed.length }) },
              ]}
            />
          }
        />
        {rows.length === 0 ? (
          <StateMessage
            icon={CalendarCheck}
            title={t(records.length === 0 ? 'none' : 'noneMissed')}
            description={t(records.length === 0 ? 'noneBody' : 'noneMissedBody')}
          />
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {[...days].map(([date, list]) => (
              <li key={date} className="px-4 py-3 md:px-6">
                <h3 className="text-label font-semibold text-ink-secondary">{dates.date(date)}</h3>
                <ul className="mt-1.5 grid gap-2.5">
                  {list.map((row) => (
                    <li key={row.id}>
                      <AttendanceLine row={row} withDate={false} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
