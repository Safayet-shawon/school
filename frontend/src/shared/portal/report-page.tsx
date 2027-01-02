'use client';

import { Award, TrendingDown, TrendingUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { OwnReport, OwnSchoolDay, ReportPeriod } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card, CardHeader } from '@/design-system/components/card';
import { Segmented } from '@/design-system/components/tabs';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useHasModule, useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '../academic-planning/date-steps';
import { PrintButton, PrintHead } from '../academic-planning/print-parts';
import { usePercent } from '../attendance/tally';
import { useResultNumber } from '../examinations/result-parts';
import { useDates } from '../forms/use-dates';
import { PageHeader } from '../records/page-header';
import { QueryView } from '../shell/query-view';
import { AttendanceFigure, CountingRules } from './attendance-parts';
import { Bar, CardSkeleton, Quiet, WithDay } from './parts';
import { useOwnReport } from './queries';
import { ResultBadge } from './result-parts';
import { TaskItem } from './support-parts';

const paper = 'break-inside-avoid print:border-0 print:shadow-none';

/** One week or one month on a page, from the records of attendance, homework and results. */
export function ReportPage() {
  const shell = useTranslations('Shell');
  const t = useTranslations('Portal.report');
  return (
    <>
      <div className="print:hidden">
        <PageHeader
          title={shell('nav_own_reports')}
          description={t('about')}
          action={<PrintButton />}
        />
      </div>
      <WithDay>{(day) => <Report day={day} />}</WithDay>
    </>
  );
}

function Report({ day: { date: today } }: { day: OwnSchoolDay }) {
  const t = useTranslations('Portal.report');
  const routines = useTranslations('Planning.routines');
  const { weekStartsOn } = useWorkspace().institution;
  const [period, setPeriod] = useState<ReportPeriod>('week');
  const [on, setOn] = useState(today);
  const query = useOwnReport({ period, on });
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <Segmented<ReportPeriod>
          label={routines('view')}
          value={period}
          onValueChange={setPeriod}
          options={[
            { value: 'week', label: t('week') },
            { value: 'month', label: t('month') },
          ]}
        />
        <DateSteps
          span={period}
          day={on}
          today={today}
          weekStartsOn={weekStartsOn}
          onChange={setOn}
        />
      </div>
      <QueryView query={query} loading={<CardSkeleton rows={6} />}>
        {(report) => <Sheet report={report} today={today} />}
      </QueryView>
    </>
  );
}

function Sheet({ report, today }: { report: OwnReport; today: string }) {
  const t = useTranslations('Portal.report');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const hasExaminations = useHasModule()('examinations');
  const { student, attendance, homework, results, tasks, achievements } = report;
  const place = [
    student.section ? localized(student.section) : null,
    student.roll === null ? null : records('rollNamed', { roll: format.number(student.roll) }),
    student.institutionalId,
  ].filter(Boolean);
  return (
    <div className="grid max-w-5xl grid-cols-1 gap-4 print:gap-2">
      <PrintHead
        title={`${t(report.period === 'week' ? 'weekTitle' : 'monthTitle')}: ${localized(student.name)}`}
        facts={[...place, dates.range(report.from, report.to)]}
        today={today}
      />
      <p className="text-ink-secondary print:hidden">
        <span className="font-semibold text-ink">{localized(student.name)}</span> ·{' '}
        {place.join(' · ')} · {dates.range(report.from, report.to)}
      </p>
      {report.finished ? null : (
        <p className="text-label text-ink-secondary">{t('running', { date: dates.date(today) })}</p>
      )}
      <Card aria-labelledby="report-attendance" className={paper}>
        <CardHeader title={t('attendance')} titleId="report-attendance" />
        <div className="grid gap-6 border-t border-line px-4 py-4 md:grid-cols-2 md:px-6">
          <div className="grid content-start gap-3">
            <AttendanceFigure
              tally={attendance.tally}
              basis={attendance.basis}
              rules={attendance.rules}
            />
            <Change report={report} />
            <CountingRules basis={attendance.basis} rules={attendance.rules} />
          </div>
          {attendance.subjects.length > 0 ? <Subjects report={report} /> : null}
        </div>
      </Card>
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 print:gap-2">
        <Card aria-labelledby="report-homework" className={paper}>
          <CardHeader title={t('homework')} titleId="report-homework" />
          {homework.due === 0 ? (
            <Quiet>{t('noHomework')}</Quiet>
          ) : (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line px-4 py-4 md:px-6">
              {(['due', 'done', 'notDone', 'excused', 'pending'] as const).map((key) => (
                <div key={key}>
                  <dt className="text-label text-ink-secondary">{t(`homework_${key}`)}</dt>
                  <dd className="text-heading font-semibold">{format.number(homework[key])}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
        {hasExaminations ? <Results results={results} /> : null}
        <Card aria-labelledby="report-tasks" className={paper}>
          <CardHeader title={t('tasks')} titleId="report-tasks" />
          <Rows empty={t('noTasks')}>
            {tasks.map((task) => (
              <TaskItem key={task.id} task={task} today={today} />
            ))}
          </Rows>
        </Card>
        <Card aria-labelledby="report-achievements" className={paper}>
          <CardHeader title={t('achievements')} titleId="report-achievements" />
          <Rows empty={t('noAchievements')}>
            {achievements.map((row) => (
              <p key={row.id} className="flex items-start gap-2.5">
                <Award className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block font-semibold">{localized(row.title)}</span>
                  <span className="text-label text-ink-muted">{dates.date(row.awardedOn)}</span>
                </span>
              </p>
            ))}
          </Rows>
        </Card>
      </div>
    </div>
  );
}

function Rows({ empty, children }: { empty: string; children: ReactNode[] }) {
  if (children.length === 0) return <Quiet>{empty}</Quiet>;
  return (
    <ul className="divide-y divide-line border-t border-line">
      {children.map((child, index) => (
        <li key={index} className="px-4 py-3.5 md:px-6">
          {child}
        </li>
      ))}
    </ul>
  );
}

/** Against the week or month before. Without a figure on both sides there is nothing to compare. */
function Change({ report }: { report: OwnReport }) {
  const t = useTranslations('Portal.report');
  const percent = usePercent();
  const { tally, previous } = report.attendance;
  if (tally.percent === null || previous.percent === null) {
    return <p className="text-label text-ink-muted">{t('noEarlier')}</p>;
  }
  const by = Math.round((tally.percent - previous.percent) * 10) / 10;
  if (by === 0) {
    return <p className="text-label text-ink-secondary">{t('same')}</p>;
  }
  return (
    <p>
      <Badge tone={by > 0 ? 'success' : 'warning'} icon={by > 0 ? TrendingUp : TrendingDown}>
        {t(by > 0 ? 'more' : 'less', { before: percent(previous.percent) })}
      </Badge>
    </p>
  );
}

function Subjects({ report }: { report: OwnReport }) {
  const t = useTranslations('Portal.report');
  const reports = useTranslations('Teaching.reports');
  const localized = useLocalized();
  const percent = usePercent();
  return (
    <div>
      <h3 className="mb-3 font-semibold">{t('bySubject')}</h3>
      <ul className="grid gap-3">
        {report.attendance.subjects.map(({ subject, tally }) => (
          <li key={subject.id}>
            <p className="flex items-baseline justify-between gap-4 text-label">
              <span className="min-w-0 font-medium">{localized(subject.name)}</span>
              <span className="shrink-0 tabular-nums">
                {percent(tally.percent)}{' '}
                <span className="text-ink-muted">
                  ({reports('of_lesson', { attended: tally.attended, counted: tally.counted })})
                </span>
              </span>
            </p>
            {tally.percent === null ? null : <Bar percent={tally.percent} className="mt-1" />}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Results({ results }: { results: OwnReport['results'] }) {
  const t = useTranslations('Portal.report');
  const words = useTranslations('Examinations.results');
  const localized = useLocalized();
  const number = useResultNumber();
  return (
    <Card aria-labelledby="report-results" className={paper}>
      <CardHeader title={t('results')} titleId="report-results" />
      <Rows empty={t('noResults')}>
        {results.map((result) => (
          <div key={result.examId} className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold">{localized(result.exam)}</p>
              <p className="text-label text-ink-secondary">
                {words('gpa')}: {number(result.gpa, result.gpa === null ? undefined : 2)} ·{' '}
                {words('grade')}: {result.grade ?? words('incompleteShort')}
              </p>
            </div>
            <ResultBadge status={result.status} />
          </div>
        ))}
      </Rows>
    </Card>
  );
}
