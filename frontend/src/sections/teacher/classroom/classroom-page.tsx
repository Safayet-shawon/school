'use client';

import {
  ArrowLeft,
  BookOpenCheck,
  ClipboardCheck,
  History,
  LifeBuoy,
  ListChecks,
  NotebookPen,
  Plus,
  Presentation,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { Classroom, ClassroomRecord, Homework } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import { courseKey } from '@/shared/academic-planning/plans/course-fields';
import { ProgressBar } from '@/shared/academic-planning/syllabus/progress-bar';
import { RegisterBadge } from '@/shared/attendance/status';
import { LessonReviews } from '@/shared/discipline/lesson-reviews';
import { useDates } from '@/shared/forms/use-dates';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { FollowUpBadge } from '@/shared/teaching/follow-up-badge';
import { useClassroom } from '@/shared/teaching/queries';

const FollowUpForm = whenOpened(() =>
  import('@/shared/teaching/follow-up-form').then((module) => module.FollowUpForm),
);
const RecordForm = whenOpened(() => import('./record-form').then((module) => module.RecordForm));
const LessonProgress = whenOpened(() =>
  import('./lesson-progress').then((module) => module.LessonProgress),
);
const PlanningForms = whenOpened(() =>
  import('./planning-forms').then((module) => module.PlanningForms),
);

/** Everything about one lesson on one page, put together from records the school already has. */
export function ClassroomPage({ lessonId }: { lessonId: string }) {
  const common = useTranslations('Common');
  const query = useClassroom(lessonId);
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
      {(classroom) => <Lesson classroom={classroom} />}
    </QueryView>
  );
}

type Asked =
  | { what: 'record' }
  | { what: 'progress'; counted: boolean }
  | { what: 'plan' }
  | { what: 'homework' }
  | { what: 'followUp'; homework: Homework };

function Lesson({ classroom }: { classroom: Classroom }) {
  const t = useTranslations('Teaching.classroom');
  const words = useTranslations('Planning.schedule');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const { lesson, stage, attendance, record, syllabus, mayRecord, mayPlan } = classroom;
  const [form, setForm] = useState<{ key: number; open: boolean; asked: Asked }>({
    key: 0,
    open: false,
    asked: { what: 'record' },
  });
  const show = (asked: Asked) => setForm(({ key }) => ({ key: key + 1, open: true, asked }));
  const dialog = {
    key: form.key,
    onOpenChange: (open: boolean) => setForm((now) => ({ ...now, open })),
  };
  const isOpen = (what: Asked['what']) => form.open && form.asked.what === what;
  const { asked } = form;
  const takes = attendance !== null && attendance.state !== 'submitted' && attendance.maySubmit;
  const mayAny = useCanAnywhere();
  const mayUpdate = syllabus?.mayUpdate ?? false;
  const course = courseKey(lesson.section.id, lesson.subject.id);

  return (
    <div className="grid grid-cols-1 gap-4">
      <header>
        <Link
          href="/teacher"
          className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline md:min-h-8"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('back')}
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Text as="h1" variant="title">
                {localized(lesson.subject.name)}, {localized(lesson.section.name)}
              </Text>
              <Badge tone={stage === 'current' ? 'info' : 'neutral'}>{t(`stage_${stage}`)}</Badge>
            </div>
            <p className="text-ink-secondary">
              {format.dateTime(new Date(`${lesson.date}T12:00:00Z`), 'weekday', {
                timeZone: 'UTC',
              })}
              , {dates.hours(lesson.startsAt, lesson.endsAt)} · {localized(lesson.period.name)} ·{' '}
              {lesson.room ? localized(lesson.room.name) : words('noRoom')}
            </p>
            {lesson.cover && lesson.teacher ? (
              <p className="text-label font-semibold text-warning">
                {words('coverFor', { teacher: localized(lesson.teacher.name) })}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            {takes ? (
              <Button asChild size="lg" className="max-sm:w-full">
                <Link href={`/teacher/attendance/${lesson.id}`}>
                  <ClipboardCheck aria-hidden />
                  {t(attendance.state === 'draft' ? 'goOnAttendance' : 'takeAttendance')}
                </Link>
              </Button>
            ) : null}
            {mayRecord ? (
              <Button
                size="lg"
                variant={takes || record?.completed ? 'secondary' : 'primary'}
                className="max-sm:w-full"
                onClick={() => show({ what: 'record' })}
              >
                <NotebookPen aria-hidden />
                {t(record ? 'editRecord' : 'addRecord')}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {stage === 'paused' ? <Alert tone="warning" title={t('paused')} /> : null}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Part icon={ClipboardCheck} title={t('attendance')}>
          {attendance ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid gap-1">
                <p>
                  <RegisterBadge register={attendance} />
                </p>
                {attendance.state === 'submitted' && attendance.counts ? (
                  <p className="text-ink-secondary">
                    {t('counts', {
                      present: attendance.counts.present + attendance.counts.late,
                      total: attendance.counts.total,
                      absent: attendance.counts.absent,
                    })}
                  </p>
                ) : null}
              </div>
              <Link
                href={`/teacher/attendance/${lesson.id}`}
                className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
              >
                {t('openRegister')}
              </Link>
            </div>
          ) : (
            <Quiet>{t('noAttendance')}</Quiet>
          )}
        </Part>

        <Part icon={History} title={t('previous')}>
          {classroom.previous ? (
            <RecordText record={classroom.previous} dated />
          ) : (
            <Quiet>{t('noPrevious')}</Quiet>
          )}
        </Part>

        <Part
          icon={BookOpenCheck}
          title={t('syllabus')}
          action={
            syllabus && mayUpdate ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => show({ what: 'progress', counted: true })}
              >
                {t('updateProgress')}
              </Button>
            ) : null
          }
        >
          {syllabus ? <Progress syllabus={syllabus} /> : <Quiet>{t('noSyllabus')}</Quiet>}
        </Part>

        <Part
          icon={Presentation}
          title={t('plan')}
          action={
            mayPlan && !classroom.plan ? (
              <Button variant="secondary" size="sm" onClick={() => show({ what: 'plan' })}>
                <Plus aria-hidden />
                {t('addPlan')}
              </Button>
            ) : null
          }
        >
          {classroom.plan ? <Plan plan={classroom.plan} /> : <Quiet>{t('noPlan')}</Quiet>}
        </Part>

        {mayAny('discipline.view') ? <Reviews classroom={classroom} /> : null}
        <Part icon={NotebookPen} title={t('record')}>
          {record ? (
            <RecordText record={record} />
          ) : (
            <Quiet>
              {t(mayRecord ? 'noRecord' : stage === 'upcoming' ? 'recordLater' : 'noRecord')}
            </Quiet>
          )}
        </Part>

        <Part
          icon={ListChecks}
          title={t('homework')}
          action={
            mayPlan ? (
              <Button variant="secondary" size="sm" onClick={() => show({ what: 'homework' })}>
                <Plus aria-hidden />
                {t('addHomework')}
              </Button>
            ) : null
          }
        >
          {classroom.homework.length === 0 ? (
            <Quiet>{t('noHomework')}</Quiet>
          ) : (
            <ul className="-my-3 divide-y divide-line">
              {classroom.homework.map((item) => (
                <HomeworkRow
                  key={item.id}
                  homework={item}
                  onFollowUp={() => show({ what: 'followUp', homework: item })}
                />
              ))}
            </ul>
          )}
        </Part>
      </div>
      <p className="text-caption text-ink-muted">{t('source')}</p>

      <RecordForm
        {...dialog}
        key={`record ${dialog.key}`}
        open={isOpen('record')}
        classroom={classroom}
        onSaved={(first) => {
          if (first && mayUpdate) show({ what: 'progress', counted: false });
        }}
      />
      {syllabus ? (
        <LessonProgress
          {...dialog}
          key={`progress ${dialog.key}`}
          open={isOpen('progress')}
          classroom={classroom}
          curriculumId={syllabus.curriculumId}
          counted={asked.what === 'progress' ? asked.counted : true}
        />
      ) : null}
      {mayPlan ? (
        <PlanningForms
          {...dialog}
          key={`planning ${dialog.key}`}
          open={isOpen('plan') || isOpen('homework')}
          what={asked.what === 'plan' ? 'plan' : 'homework'}
          plan={classroom.plan}
          start={{ course, date: lesson.date }}
        />
      ) : null}
      <FollowUpForm
        {...dialog}
        key={`follow ${dialog.key}`}
        open={isOpen('followUp')}
        homeworkId={asked.what === 'followUp' ? asked.homework.id : ''}
        title={asked.what === 'followUp' ? asked.homework.title : ''}
      />
    </div>
  );
}

/** Corrective work that waits for this lesson, and the way to report something from it. */
function Reviews({ classroom: { lesson, stage } }: { classroom: Classroom }) {
  const t = useTranslations('Discipline');
  const mayReport = useCanAnywhere()('discipline.report');
  const from = new URLSearchParams({
    section: lesson.section.id,
    subject: lesson.subject.id,
    lesson: lesson.id,
    date: lesson.date,
  });
  return (
    <Card aria-label={t('lessonReviews')}>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <LifeBuoy className="size-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
            {t('lessonReviews')}
          </span>
        }
        action={
          mayReport && (stage === 'current' || stage === 'finished') ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={`/teacher/discipline/new?${from}`}>{t('report')}</Link>
            </Button>
          ) : null
        }
      />
      <div className="border-t border-line">
        <LessonReviews lessonId={lesson.id} />
      </div>
    </Card>
  );
}

function Part({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: typeof History;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card aria-label={title}>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <Icon className="size-5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
            {title}
          </span>
        }
        action={action}
      />
      <div className="border-t border-line px-4 py-4 md:px-6">{children}</div>
    </Card>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => (
  <p className="text-ink-secondary">{children}</p>
);

function RecordText({ record, dated }: { record: ClassroomRecord; dated?: boolean }) {
  const t = useTranslations('Teaching.classroom');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  return (
    <div className="grid gap-2">
      <p className="text-label text-ink-secondary">
        {dated
          ? t('taughtOn', { date: dates.date(record.date), name: localized(record.teacher) })
          : t('savedAt', { at: moment(record.savedAt), name: localized(record.teacher) })}
      </p>
      {record.chapter ? <p className="font-semibold">{localized(record.chapter.title)}</p> : null}
      {record.topics.length > 0 ? (
        <p className="text-label text-ink-secondary">
          {t('topics', { names: record.topics.map((topic) => localized(topic.title)).join(', ') })}
        </p>
      ) : null}
      {record.taught ? <p className="break-words whitespace-pre-line">{record.taught}</p> : null}
      {record.notes ? (
        <p className="border-l-2 border-line pl-3 break-words whitespace-pre-line text-ink-secondary">
          {record.notes}
        </p>
      ) : null}
      {dated ? null : (
        <p>
          <Badge tone={record.completed ? 'success' : 'warning'}>
            {t(record.completed ? 'completed' : 'notCompleted')}
          </Badge>
        </p>
      )}
    </div>
  );
}

function Progress({ syllabus }: { syllabus: NonNullable<Classroom['syllabus']> }) {
  const t = useTranslations('Teaching.classroom');
  const words = useTranslations('Planning.syllabus');
  const localized = useLocalized();
  const format = useFormat();
  const { progress, current, next } = syllabus;
  return (
    <div className="grid gap-4">
      <div>
        <p className="mb-2 flex flex-wrap justify-between gap-x-4 text-label">
          <span className="font-semibold">
            {words('progress')} {words('percent', { value: format.number(progress.percent) })}
          </span>
          <span className="text-ink-secondary">
            {words('expected', { value: format.number(progress.expected) })}
          </span>
        </p>
        <ProgressBar percent={progress.percent} expected={progress.expected} />
      </div>
      {current ? (
        <div>
          <p className="text-label text-ink-secondary">{t('currentChapter')}</p>
          <p className="font-semibold">{localized(current.chapter.title)}</p>
          <p className="text-label text-ink-secondary">
            {words('taughtOf', {
              taught: format.number(current.lessonsTaught),
              planned: format.number(current.plannedLessons),
            })}
          </p>
          {current.taught.length > 0 ? (
            <p className="mt-1 text-label">
              {t('topicsDone', {
                names: current.taught.map((topic) => localized(topic.title)).join(', '),
              })}
            </p>
          ) : null}
          {current.left.length > 0 ? (
            <p className="mt-1 text-label font-semibold">
              {t('topicsLeft', {
                names: current.left.map((topic) => localized(topic.title)).join(', '),
              })}
            </p>
          ) : null}
          {current.objectives ? (
            <p className="mt-1 text-label whitespace-pre-line text-ink-secondary">
              {t('objectives', { text: current.objectives })}
            </p>
          ) : null}
        </div>
      ) : null}
      {next ? (
        <div>
          <p className="text-label text-ink-secondary">{t('nextChapter')}</p>
          <p className="font-semibold">{localized(next.chapter.title)}</p>
          {next.objectives ? (
            <p className="text-label whitespace-pre-line text-ink-secondary">
              {t('objectives', { text: next.objectives })}
            </p>
          ) : null}
        </div>
      ) : null}
      {!current && !next ? <Quiet>{t('allTaught')}</Quiet> : null}
    </div>
  );
}

function Plan({ plan }: { plan: NonNullable<Classroom['plan']> }) {
  const t = useTranslations('Planning.plans');
  const status = useTranslations('Admin.status');
  const localized = useLocalized();
  const details = [
    [t('objectives'), plan.objectives],
    [t('topics'), plan.topics.map((topic) => localized(topic.title)).join(', ')],
    [t('activities'), plan.activities],
    [t('materials'), plan.materials],
    [t('notes'), plan.notes],
  ] as const;
  return (
    <div className="grid gap-3">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {plan.title}
        {plan.status === 'draft' ? <Badge tone="warning">{status('draft')}</Badge> : null}
      </p>
      <dl className="grid gap-2.5">
        {details
          .filter(([, text]) => text)
          .map(([label, text]) => (
            <div key={label}>
              <dt className="text-label font-semibold">{label}</dt>
              <dd className="break-words whitespace-pre-line text-ink-secondary">{text}</dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

function HomeworkRow({ homework, onFollowUp }: { homework: Homework; onFollowUp: () => void }) {
  const t = useTranslations('Planning');
  const status = useTranslations('Admin.status');
  const dates = useDates();
  const { followUp } = homework;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <div className="min-w-0">
        <p className="font-semibold break-words">{homework.title}</p>
        <p className="text-label text-ink-secondary">
          {t(`plans.${homework.kind}`)} ·{' '}
          {t('plans.givenAndDue', {
            given: dates.date(homework.assignedOn),
            due: dates.date(homework.dueOn),
          })}
        </p>
        <p className="mt-1">
          {followUp ? (
            <FollowUpBadge followUp={followUp} />
          ) : (
            <Badge tone="warning">{status('draft')}</Badge>
          )}
        </p>
      </div>
      {followUp?.mayFollowUp ? (
        <Button variant="secondary" size="sm" onClick={onFollowUp}>
          {t('followUp.open')}
          <span className="sr-only">: {homework.title}</span>
        </Button>
      ) : null}
    </li>
  );
}
