'use client';

import { CalendarOff, Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AttendanceSummary } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Drawer } from '@/design-system/components/overlay';
import { Select } from '@/design-system/components/select';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { pickText, useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useWorkspace } from '@/platform/workspace-context';
import { DateSteps } from '@/shared/academic-planning/date-steps';
import { useDates } from '@/shared/forms/use-dates';
import { csvOf, saveTextFile } from '@/shared/records/csv';
import { QueryView } from '@/shared/shell/query-view';
import type { CourseChoice } from './course-choice';
import { periodOf, type Span } from './period';
import { useAttendanceSummary, useStudentAttendance } from './queries';
import type { AttendanceBase } from './register-page';
import { StatusMark } from './status';
import { TallyCounts, TallyFigure, unitOfOne, usePercent } from './tally';
import { useRegisterWords } from './use-register-words';
import { useTallyColumns } from './use-tally-columns';
import { Roll } from './roll';

interface ReportsTabProps {
  courses: readonly CourseChoice[];
  today: string;
  base: AttendanceBase;
}

/** How a section stands over a week or a month, by rules that the page itself explains. */
export function ReportsTab({ courses, today, base }: ReportsTabProps) {
  const t = useTranslations('Teaching.reports');
  const history = useTranslations('Teaching.history');
  const { weekStartsOn } = useWorkspace().institution;
  const [span, setSpan] = useState<Span>('month');
  const [day, setDay] = useState(today);
  const [chosen, setChosen] = useState(courses[0]?.value ?? '');
  const course = courses.find((item) => item.value === chosen) ?? courses[0];
  if (!course) {
    return (
      <Card>
        <StateMessage icon={CalendarOff} title={t('noCourses')} description={t('noCoursesBody')} />
      </Card>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      <Card aria-label={t('title')}>
        <div className="flex flex-wrap items-center gap-3 px-4 py-3.5 md:px-6">
          <Select
            aria-label={history('course')}
            value={course.value}
            onValueChange={setChosen}
            options={courses}
            className="sm:w-auto sm:min-w-56"
          />
          <Segmented
            label={history('span')}
            value={span}
            onValueChange={setSpan}
            options={[
              { value: 'week', label: history('week') },
              { value: 'month', label: history('month') },
            ]}
          />
          <DateSteps
            span={span}
            day={day}
            today={today}
            weekStartsOn={weekStartsOn}
            onChange={setDay}
          />
        </div>
      </Card>
      <Report course={course} range={periodOf(span, day, weekStartsOn)} base={base} />
    </div>
  );
}

function Report({
  course,
  range,
  base,
}: {
  course: CourseChoice;
  range: { from: string; to: string };
  base: AttendanceBase;
}) {
  const t = useTranslations('Teaching.reports');
  const common = useTranslations('Common');
  const query = useAttendanceSummary({
    sectionId: course.sectionId,
    subjectId: course.subjectId,
    ...range,
  });
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={6} label={common('loading')} />
        </Card>
      }
    >
      {(summary) =>
        summary.tally.counted === 0 ? (
          <Card>
            <StateMessage
              icon={CalendarOff}
              title={t('empty')}
              description={t('emptyBody', { pending: summary.pending })}
            />
          </Card>
        ) : (
          <div
            aria-busy={query.isPlaceholderData}
            className="grid grid-cols-1 gap-4 transition-opacity aria-busy:opacity-60"
          >
            <Overall summary={summary} course={course} />
            <Students summary={summary} course={course} />
            <Days summary={summary} base={base} />
          </div>
        )
      }
    </QueryView>
  );
}

function Overall({ summary, course }: { summary: AttendanceSummary; course: CourseChoice }) {
  const t = useTranslations('Teaching.reports');
  const status = useTranslations('Teaching.status');
  const names = useTranslations('Teaching.register');
  const locale = useLocale();
  const dates = useDates();
  const percent = usePercent();
  const mayExport = useCanAnywhere()('attendance.export');
  const { tally, basis } = summary;
  const download = () =>
    saveTextFile(
      `attendance-${course.sectionId}${course.subjectId ? `-${course.subjectId}` : ''}-${summary.from}-${summary.to}.csv`,
      csvOf([
        [course.label, dates.range(summary.from, summary.to)],
        [
          names('roll'),
          names('name'),
          status('present'),
          status('absent'),
          status('late'),
          status('excused'),
          t('counted'),
          t('attended'),
          `${t('percent')} %`,
        ],
        ...summary.students.map(({ student, tally: own }) => [
          student.roll ?? '',
          pickText(student.name, locale),
          own.present,
          own.absent,
          own.late,
          own.excused,
          own.counted,
          own.attended,
          own.percent ?? '',
        ]),
      ]),
    );
  return (
    <Card aria-labelledby="report-overall">
      <CardHeader
        title={course.label}
        titleId="report-overall"
        description={dates.range(summary.from, summary.to)}
        action={
          mayExport ? (
            <Button variant="secondary" onClick={download}>
              <Download aria-hidden />
              {t('download')}
            </Button>
          ) : null
        }
      />
      <div className="grid gap-5 border-t border-line px-4 py-4 md:grid-cols-[16rem_minmax(0,1fr)] md:px-6">
        <div>
          <p className="text-label text-ink-secondary">{t('percent')}</p>
          <p className="text-figure font-semibold tabular-nums">{percent(tally.percent)}</p>
          <p className="text-label text-ink-secondary">
            {t(`of_${basis}`, { attended: tally.attended, counted: tally.counted })}
          </p>
          <p className="mt-1 text-label text-ink-secondary">
            {t('target', {
              target: percent(summary.targetPercent),
              minimum: percent(summary.minimumPercent),
            })}
          </p>
        </div>
        <div className="grid content-start gap-4">
          <TallyCounts tally={tally} />
          <p className="text-label text-ink-secondary">
            {t('schoolDays', { count: summary.schoolDays })}
            {summary.pending > 0 ? (
              <span className="font-semibold text-danger">
                {' '}
                {t('pending', { count: summary.pending })}
              </span>
            ) : null}
          </p>
        </div>
      </div>
      <div className="border-t border-line px-4 py-3 text-caption text-ink-secondary md:px-6">
        <p>{t(`basis_${basis}`)}</p>
        <p>
          {summary.lateCountsAsPresent === null
            ? t('lateMixed')
            : t(summary.lateCountsAsPresent ? 'lateCounts' : 'lateAbsent')}{' '}
          {summary.excused === null
            ? t('excusedMixed')
            : t(summary.excused === 'left_out' ? 'excusedOut' : 'excusedAbsent')}{' '}
          {t('neverCounted')}
          {summary.sample ? ` ${names('sample')}` : null}
        </p>
      </div>
    </Card>
  );
}

function Students({ summary, course }: { summary: AttendanceSummary; course: CourseChoice }) {
  const t = useTranslations('Teaching.reports');
  const names = useTranslations('Teaching.register');
  const localized = useLocalized();
  const counts = useTallyColumns<AttendanceSummary['students'][number]>((row) => row.tally);
  const [open, setOpen] = useState<{ id: string; name: string } | null>(null);
  const extra = summary.students.some((row) => row.earlyExits + row.missedLessons > 0);
  return (
    <Card aria-labelledby="report-students" className="overflow-hidden">
      <CardHeader title={t('byStudent')} titleId="report-students" />
      <DataTable
        caption={t('byStudent')}
        rows={summary.students}
        getKey={(row) => row.student.id}
        columns={[
          {
            key: 'name',
            header: names('name'),
            role: 'lead',
            cell: ({ student, active }) => (
              <span className="flex flex-wrap items-center gap-x-2.5">
                <Roll roll={student.roll} />
                <button
                  type="button"
                  onClick={() => setOpen({ id: student.id, name: localized(student.name) })}
                  className="min-h-11 text-left font-semibold text-primary hover:underline md:min-h-8"
                >
                  {localized(student.name)}
                </button>
                {active ? null : <Badge>{t('left')}</Badge>}
              </span>
            ),
          },
          ...counts,
          ...(extra
            ? [
                {
                  key: 'extra',
                  header: t('apart'),
                  cell: (row: AttendanceSummary['students'][number]) =>
                    [
                      row.earlyExits ? t('earlyExits', { count: row.earlyExits }) : null,
                      row.missedLessons ? t('missedLessons', { count: row.missedLessons }) : null,
                    ]
                      .filter(Boolean)
                      .join(', ') || '–',
                },
              ]
            : []),
          {
            key: 'percent',
            header: t('percent'),
            align: 'end' as const,
            cell: (row) => <TallyFigure tally={row.tally} basis={unitOfOne(summary.basis)} />,
          },
        ]}
      />
      {extra ? (
        <p className="border-t border-line px-4 py-3 text-caption text-ink-secondary md:px-6">
          {t('apartBody')}
        </p>
      ) : null}
      <StudentDrawer
        student={open}
        onClose={() => setOpen(null)}
        course={course}
        range={{ from: summary.from, to: summary.to }}
      />
    </Card>
  );
}

function Days({ summary, base }: { summary: AttendanceSummary; base: AttendanceBase }) {
  const t = useTranslations('Teaching.reports');
  const checks = useTranslations('Teaching.checkpoint');
  const format = useFormat();
  const counts = useTallyColumns<AttendanceSummary['days'][number]>((row) => row.tally);
  return (
    <Card aria-labelledby="report-days" className="overflow-hidden">
      <CardHeader title={t('byDay')} titleId="report-days" />
      <DataTable
        caption={t('byDay')}
        rows={summary.days}
        getKey={(row) => row.sessionId}
        columns={[
          {
            key: 'date',
            header: t('date'),
            role: 'lead',
            cell: (row) => (
              <Link
                href={`${base}/${row.sessionId}`}
                className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-8"
              >
                {format.dateTime(new Date(`${row.date}T12:00:00Z`), 'weekday', {
                  timeZone: 'UTC',
                })}
              </Link>
            ),
          },
          { key: 'check', header: t('check'), cell: (row) => checks(row.checkpoint) },
          ...counts,
          {
            key: 'percent',
            header: t('percent'),
            align: 'end' as const,
            cell: (row) => <TallyFigure tally={row.tally} basis="students" />,
          },
        ]}
      />
    </Card>
  );
}

/** One student's marks, day by day, with what each of them counted for. */
export function StudentDrawer({
  student,
  onClose,
  course,
  range,
}: {
  student: { id: string; name: string } | null;
  onClose: () => void;
  course: Pick<CourseChoice, 'sectionId' | 'subjectId' | 'label'>;
  range: { from: string; to: string };
}) {
  const common = useTranslations('Common');
  const dates = useDates();
  // Keeps the name in place while the drawer closes.
  const [last, setLast] = useState(student);
  if (student && student !== last) setLast(student);
  return (
    <Drawer
      open={student !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="wide"
      title={last?.name ?? ''}
      description={`${course.label} · ${dates.range(range.from, range.to)}`}
      closeLabel={common('close')}
    >
      {last ? (
        <StudentMarks
          studentId={last.id}
          query={{ sectionId: course.sectionId, subjectId: course.subjectId, ...range }}
        />
      ) : null}
    </Drawer>
  );
}

function StudentMarks({
  studentId,
  query: asked,
}: {
  studentId: string;
  query: { sectionId: string; subjectId?: string; from: string; to: string };
}) {
  const t = useTranslations('Teaching.reports');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const words = useRegisterWords();
  const query = useStudentAttendance(studentId, asked);
  return (
    <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
      {(own) => (
        <div>
          <div className="grid gap-4 border-b border-line px-5 pb-5 sm:px-6">
            <p>
              <TallyFigure tally={own.tally} basis={unitOfOne(own.basis)} />
            </p>
            <TallyCounts tally={own.tally} />
          </div>
          {own.records.length === 0 ? (
            <p className="px-5 py-6 text-ink-secondary sm:px-6">{t('empty')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {own.records.map((row) => (
                <li
                  key={row.session.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 sm:px-6"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{words.when(row.session)}</p>
                    <p className="text-label text-ink-secondary">
                      {localized(row.session.subject.name)} · {words.check(row.session)}
                    </p>
                    <p className="text-label text-ink-secondary empty:hidden">
                      {words.extras(row.value)}
                    </p>
                  </div>
                  <div className="text-right">
                    <StatusMark status={row.value.status} />
                    {row.counted ? null : (
                      <p className="text-caption text-ink-muted">{t('notCounted')}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </QueryView>
  );
}
