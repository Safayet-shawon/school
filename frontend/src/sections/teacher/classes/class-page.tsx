'use client';

import { ArrowLeft, ClipboardCheck, DoorOpen, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AttendanceSummary, TeacherClassDetail } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { SearchInput } from '@/design-system/components/input';
import { SkeletonRows } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { ProgressBar } from '@/shared/academic-planning/syllabus/progress-bar';
import { RegisterRows } from '@/shared/attendance/register-list';
import { Roll } from '@/shared/attendance/roll';
import { StudentDrawer } from '@/shared/attendance/reports-tab';
import { RegisterBadge } from '@/shared/attendance/status';
import { TallyFigure, unitOfOne, usePercent } from '@/shared/attendance/tally';
import { useDates } from '@/shared/forms/use-dates';
import { QueryView } from '@/shared/shell/query-view';
import { useOwnClass } from '@/shared/teaching/queries';

export function ClassPage({ sectionId }: { sectionId: string }) {
  const common = useTranslations('Common');
  const query = useOwnClass(sectionId);
  return (
    <QueryView
      query={query}
      page
      loading={
        <Card>
          <SkeletonRows rows={8} label={common('loading')} />
        </Card>
      }
    >
      {(own) => <Section own={own} />}
    </QueryView>
  );
}

function Section({ own }: { own: TeacherClassDetail }) {
  const t = useTranslations('Teaching.classes');
  const localized = useLocalized();
  const { today, classTeacher } = own;
  const takes = today !== null && today.state !== 'submitted' && today.maySubmit;
  return (
    <div className="grid grid-cols-1 gap-4">
      <header>
        <Link
          href="/teacher/classes"
          className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline md:min-h-8"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('all')}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Text as="h1" variant="title">
                {localized(own.section.name)}
              </Text>
              {classTeacher ? <Badge tone="info">{t('classTeacher')}</Badge> : null}
            </div>
            <p className="text-ink-secondary">
              {[
                t('students', { count: own.students }),
                localized(own.shift.name),
                own.room ? localized(own.room.name) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {today ? (
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-label text-ink-secondary">
                {t('attendanceToday')}
                <RegisterBadge register={today} />
              </p>
            ) : null}
          </div>
          {today ? (
            <Button
              asChild
              size="lg"
              variant={takes ? 'primary' : 'secondary'}
              className="max-sm:w-full"
            >
              <Link href={`/teacher/attendance/${today.id}`}>
                <ClipboardCheck aria-hidden />
                {t(takes ? 'takeAttendance' : 'openRegister')}
              </Link>
            </Button>
          ) : null}
        </div>
      </header>

      {own.missing.length > 0 ? (
        <Card aria-labelledby="class-missing">
          <CardHeader title={t('missing')} titleId="class-missing" description={t('missingBody')} />
          <div className="border-t border-line">
            <RegisterRows registers={own.missing} base="/teacher/attendance" />
          </div>
        </Card>
      ) : null}
      {classTeacher ? <FollowUp own={own} /> : null}
      {classTeacher ? (
        <>
          <Roster own={own} />
          <Courses own={own} />
        </>
      ) : (
        <>
          <Courses own={own} />
          <Roster own={own} />
        </>
      )}
      {own.former.length > 0 ? <Former own={own} /> : null}
    </div>
  );
}

/** Students the class teacher should talk to, and why. Only the attendance records say so. */
function FollowUp({ own }: { own: TeacherClassDetail }) {
  const t = useTranslations('Teaching.classes');
  const localized = useLocalized();
  const percent = usePercent();
  return (
    <Card aria-labelledby="class-follow-up">
      <CardHeader title={t('followUp')} titleId="class-follow-up" />
      {own.followUp.length === 0 ? (
        <p className="border-t border-line px-4 py-4 text-ink-secondary md:px-6">
          {t('nobodyToFollow')}
        </p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {own.followUp.map(({ student, reason, value }) => (
            <li
              key={`${student.id} ${reason}`}
              className="flex items-start gap-3 px-4 py-3.5 md:px-6"
            >
              <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
              <span>
                <span className="block font-semibold">{localized(student.name)}</span>
                <span className="block text-label text-ink-secondary">
                  {reason === 'below_minimum'
                    ? t('belowMinimum', {
                        percent: percent(value),
                        minimum: percent(own.summary?.minimumPercent ?? null),
                      })
                    : t('absentInARow', { count: value })}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Courses({ own }: { own: TeacherClassDetail }) {
  const t = useTranslations('Teaching.classes');
  const words = useTranslations('Planning.syllabus');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  if (own.courses.length === 0) return null;
  return (
    <Card aria-labelledby="class-subjects">
      <CardHeader title={t('subjects')} titleId="class-subjects" />
      <ul className="divide-y divide-line border-t border-line">
        {own.courses.map((course) => (
          <li key={course.subject.id} className="grid gap-3 px-4 py-4 md:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold">{localized(course.subject.name)}</h3>
              {course.nextLesson ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/teacher/classroom/${course.nextLesson.id}`}>
                    <DoorOpen aria-hidden />
                    {t('openNext')}
                    <span className="sr-only">: {localized(course.subject.name)}</span>
                  </Link>
                </Button>
              ) : null}
            </div>
            <dl className="grid gap-x-8 gap-y-4 md:grid-cols-3">
              <div>
                <dt className="mb-1 text-label text-ink-secondary">{t('syllabus')}</dt>
                <dd>
                  {course.progress && course.curriculumId ? (
                    <>
                      <Link
                        href={`/teacher/syllabus/${course.curriculumId}?sectionId=${own.section.id}`}
                        className="mb-2 inline-flex min-h-11 items-center font-semibold text-primary hover:underline md:min-h-6"
                      >
                        {words('percent', { value: format.number(course.progress.percent) })}
                        {course.progress.behind > 0
                          ? `, ${words('behind', { count: course.progress.behind })}`
                          : null}
                      </Link>
                      <ProgressBar
                        percent={course.progress.percent}
                        expected={course.progress.expected}
                      />
                    </>
                  ) : (
                    t('noSyllabus')
                  )}
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-label text-ink-secondary">{t('lessonAttendance')}</dt>
                <dd>
                  {course.attendance ? (
                    <TallyFigure tally={course.attendance} basis="lesson" />
                  ) : (
                    '–'
                  )}
                </dd>
              </div>
              <div>
                <dt className="mb-1 text-label text-ink-secondary">{t('lastLesson')}</dt>
                <dd>
                  {course.lastRecord ? (
                    <>
                      <span className="block font-medium">
                        {course.lastRecord.chapter
                          ? localized(course.lastRecord.chapter.title)
                          : course.lastRecord.taught}
                      </span>
                      <span className="block text-label text-ink-secondary">
                        {dates.date(course.lastRecord.date)}
                      </span>
                    </>
                  ) : (
                    t('noLastLesson')
                  )}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Roster({ own }: { own: TeacherClassDetail }) {
  const t = useTranslations('Teaching.classes');
  const reports = useTranslations('Teaching.reports');
  const words = useTranslations('Teaching.register');
  const admin = useTranslations('Admin.common');
  const localized = useLocalized();
  const dates = useDates();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<{ id: string; name: string } | null>(null);
  const summary: AttendanceSummary | null = own.summary;
  const tallies = new Map(summary?.students.map((row) => [row.student.id, row.tally]));
  const term = search.trim().toLowerCase();
  const rows = own.roster.filter(
    ({ student }) =>
      !term ||
      String(student.roll ?? '') === term ||
      [student.name.en, student.name.bn, student.institutionalId].some((text) =>
        text.toLowerCase().includes(term),
      ),
  );
  return (
    <Card aria-labelledby="class-roster" className="overflow-hidden">
      <CardHeader
        title={t('roster')}
        titleId="class-roster"
        description={
          summary ? t('rosterPeriod', { range: dates.range(summary.from, summary.to) }) : undefined
        }
      />
      <div className="border-t border-line px-4 py-3 md:px-6">
        <SearchInput
          value={search}
          onValueChange={setSearch}
          label={words('search')}
          placeholder={words('search')}
          clearLabel={admin('clearSearch')}
          className="lg:max-w-xs"
        />
      </div>
      {rows.length === 0 ? (
        <p className="border-t border-line px-4 py-6 text-ink-secondary md:px-6">
          {term ? admin('noMatch') : words('noStudents')}
        </p>
      ) : (
        <DataTable
          caption={t('roster')}
          rows={rows}
          getKey={(row) => row.student.id}
          columns={[
            {
              key: 'name',
              header: words('name'),
              role: 'lead',
              cell: ({ student }) => (
                <span className="flex items-center gap-3">
                  <Roll roll={student.roll} />
                  {summary ? (
                    <button
                      type="button"
                      onClick={() => setOpen({ id: student.id, name: localized(student.name) })}
                      className="min-h-11 text-left font-semibold text-primary hover:underline md:min-h-8"
                    >
                      {localized(student.name)}
                    </button>
                  ) : (
                    <span className="font-semibold">{localized(student.name)}</span>
                  )}
                </span>
              ),
            },
            {
              key: 'id',
              header: t('studentId'),
              cell: ({ student }) => (
                <span className="tabular-nums">{student.institutionalId}</span>
              ),
            },
            {
              key: 'joined',
              header: t('joinedOn'),
              cell: ({ joinedOn }) => dates.date(joinedOn),
            },
            ...(summary
              ? [
                  {
                    key: 'percent',
                    header: reports('percent'),
                    align: 'end' as const,
                    cell: ({ student }: TeacherClassDetail['roster'][number]) => {
                      const tally = tallies.get(student.id);
                      return tally ? (
                        <TallyFigure tally={tally} basis={unitOfOne(summary.basis)} />
                      ) : (
                        reports('nothingCounted')
                      );
                    },
                  },
                ]
              : []),
          ]}
        />
      )}
      {summary ? (
        <StudentDrawer
          student={open}
          onClose={() => setOpen(null)}
          course={{ sectionId: own.section.id, label: localized(own.section.name) }}
          range={{ from: summary.from, to: summary.to }}
        />
      ) : null}
    </Card>
  );
}

/** Kept in sight, because their marks stay in the registers of the days they were here. */
function Former({ own }: { own: TeacherClassDetail }) {
  const t = useTranslations('Teaching.classes');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <Card aria-labelledby="class-former">
      <CardHeader title={t('former')} titleId="class-former" description={t('formerBody')} />
      <ul className="divide-y divide-line border-t border-line">
        {own.former.map(({ student, leftOn }) => (
          <li key={student.id} className="flex flex-wrap justify-between gap-x-4 px-4 py-3 md:px-6">
            <span className="font-medium">{localized(student.name)}</span>
            <span className="text-label text-ink-secondary">
              {t('leftOn', { date: dates.date(leftOn) })}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
