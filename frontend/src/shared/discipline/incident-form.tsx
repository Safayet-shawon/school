'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { FormProvider, useForm, useWatch, type Path, type Resolver } from 'react-hook-form';
import * as z from 'zod/mini';
import { toProblem, type ApiProblem } from '@/api/problem';
import { disciplineService } from '@/api/services/discipline';
import type {
  DisciplineCategory,
  DisciplineCourse,
  DisciplineEvidence,
  DisciplineOverview,
  IncidentInput,
} from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import {
  CheckField,
  DateField,
  SelectField,
  TextAreaField,
  TextField,
} from '@/shared/forms/fields';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { choice, day, maybe, optionalText, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { ProblemAlert } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { TaskFields } from './case-forms';
import { categories } from './categories';
import {
  useDisciplineCourse,
  useDisciplineCourses,
  useDisciplineOverview,
  useSubmissionKey,
} from './queries';

const evidenceKinds = [
  'written_note',
  'notebook_page',
  'photo_on_file',
  'witness_statement',
  'other',
] as const satisfies readonly DisciplineEvidence['kind'][];

interface Values {
  course: string;
  occurredOn: string;
  studentId: string;
  lessonId: string | null;
  category: DisciplineCategory | '';
  description: string;
  evidence: { kind: DisciplineEvidence['kind'] | null; reference: string; note: string };
  withTask: boolean;
  task: { instructions: string; dueOn: string; reviewerId: string; reviewLessonId: string | null };
  reviewBy: string;
}

const facts = {
  course: choice(),
  occurredOn: day(),
  studentId: choice(),
  lessonId: maybe(),
  category: choice(),
  description: text(limits.incident),
  evidence: z
    .object({
      kind: maybe(),
      reference: optionalText(limits.evidenceReference),
      note: optionalText(limits.reason),
    })
    .check(
      z.refine((value) => value.kind === null || value.reference !== '', {
        error: 'required',
        path: ['reference'],
      }),
    ),
  reviewBy: day(),
};
const anything = z.object({
  instructions: z.string(),
  dueOn: z.string(),
  reviewerId: z.string(),
  reviewLessonId: maybe(),
});
const schema = z.discriminatedUnion('withTask', [
  z.object({
    ...facts,
    withTask: z.literal(true),
    task: z.object({
      instructions: text(limits.correctiveTask),
      dueOn: day(),
      reviewerId: choice(),
      reviewLessonId: maybe(),
    }),
  }),
  z.object({ ...facts, withTask: z.literal(false), task: anything }),
]);

const courseKey = ({ section, subject }: DisciplineCourse) => `${section.id} ${subject?.id ?? ''}`;

/** Reports what happened in a class of one's own, and the work that should put it right. */
export function IncidentPage() {
  const t = useTranslations('Discipline');
  const common = useTranslations('Common');
  const overview = useDisciplineOverview();
  const courses = useDisciplineCourses();
  return (
    <div className="mx-auto max-w-3xl">
      <Link
        href="/teacher/discipline"
        className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('allCases')}
      </Link>
      <PageHeader title={t('reportTitle')} description={t('reportAbout')} />
      <QueryView
        query={overview}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(data) => (
          <QueryView
            query={courses}
            loading={
              <Card>
                <SkeletonRows rows={6} label={common('loading')} />
              </Card>
            }
          >
            {(list) =>
              !data.warnings ? (
                <Alert tone="warning" title={t('noPolicy')}>
                  {t('noPolicyBody')}
                </Alert>
              ) : list.length === 0 ? (
                <Card>
                  <StateMessage
                    icon={ArrowLeft}
                    title={t('noCourses')}
                    description={t('noCoursesBody')}
                  />
                </Card>
              ) : (
                <IncidentForm overview={data} courses={list} />
              )
            }
          </QueryView>
        )}
      </QueryView>
    </div>
  );
}

function IncidentForm({
  overview: { today, sample },
  courses,
}: {
  overview: DisciplineOverview;
  courses: DisciplineCourse[];
}) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const common = useTranslations('Common');
  const router = useRouter();
  const keyFor = useSubmissionKey();
  const asked = useSearchParams();
  // A link from a class page names the course, the lesson and the day. Unknown ones are ignored.
  const [start] = useState(() => {
    const found = courses.find(
      ({ section, subject }) =>
        section.id === asked.get('section') &&
        (!asked.get('subject') || subject?.id === asked.get('subject')),
    );
    const date = asked.get('date') ?? '';
    return {
      course: found ? courseKey(found) : courses.length === 1 ? courseKey(courses[0]!) : '',
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today ? date : today,
      lessonId: found ? asked.get('lesson') : null,
    };
  });
  const [problem, setProblem] = useState<ApiProblem | null>(null);
  const save = useChange((body: IncidentInput) => disciplineService.report(body));
  const form = useForm<Values>({
    resolver: zodResolver(schema) as unknown as Resolver<Values>,
    defaultValues: {
      course: start.course,
      occurredOn: start.date,
      studentId: '',
      lessonId: start.lessonId,
      category: '',
      description: '',
      evidence: { kind: null, reference: '', note: '' },
      withTask: true,
      task: { instructions: '', dueOn: '', reviewerId: '', reviewLessonId: null },
      reviewBy: '',
    },
  });
  const { isDirty, isSubmitting } = form.formState;
  const { setValue } = form;
  const [chosen, occurredOn, withTask, evidenceKind] = useWatch({
    control: form.control,
    name: ['course', 'occurredOn', 'withTask', 'evidence.kind'],
  });
  const course = courses.find((item) => courseKey(item) === chosen);

  const submit = form.handleSubmit(async (values) => {
    setProblem(null);
    if (!course) return;
    const { evidence, task } = values;
    const body = {
      studentId: values.studentId,
      sectionId: course.section.id,
      subjectId: course.subject?.id ?? null,
      lessonId: values.lessonId,
      occurredOn: values.occurredOn,
      category: values.category as DisciplineCategory,
      description: values.description,
      evidence: evidence.kind ? { ...evidence, kind: evidence.kind } : null,
      reviewBy: values.reviewBy,
      task: values.withTask ? task : null,
    };
    try {
      const kase = await save.mutateAsync({ ...body, submissionKey: keyFor(body) });
      form.reset(values);
      toast.success(t('reported', { reference: kase.summary.reference }));
      router.push(`/teacher/discipline/${kase.summary.id}`);
    } catch (error) {
      const found = toProblem(error);
      setProblem(found);
      for (const [field, code] of Object.entries(found.fields)) {
        form.setError(field as Path<Values>, { type: 'server', message: code });
      }
      window.scrollTo({ top: 0 });
    }
  });

  return (
    <FormProvider {...form}>
      <LeaveGuard active={isDirty && !isSubmitting} onLeave={() => form.reset()} />
      <form noValidate onSubmit={submit} className="grid grid-cols-1 gap-4">
        {problem ? <ProblemAlert problem={problem} /> : null}
        {sample ? <Alert tone="info" title={t('sample')} /> : null}
        <Card aria-labelledby="report-who">
          <CardHeader title={t('whoAndWhen')} titleId="report-who" />
          <div className="grid gap-5 border-t border-line px-4 py-5 md:px-6">
            <SelectField
              name="course"
              label={t('course')}
              required
              options={courses.map((item) => ({
                value: courseKey(item),
                label: [localized(item.section.name), item.subject && localized(item.subject.name)]
                  .filter(Boolean)
                  .join(', '),
              }))}
              onChoose={() => {
                setValue('studentId', '');
                setValue('lessonId', null);
                setValue('task.reviewerId', '');
                setValue('task.reviewLessonId', null);
              }}
            />
            <DateField
              name="occurredOn"
              label={t('occurredOn')}
              max={today}
              className="sm:max-w-xs"
            />
            <Roster course={course} date={occurredOn} />
          </div>
        </Card>
        <Card aria-labelledby="report-what">
          <CardHeader
            title={t('whatHappened')}
            titleId="report-what"
            description={t('whatHappenedAbout')}
          />
          <div className="grid gap-5 border-t border-line px-4 py-5 md:px-6">
            <SelectField
              name="category"
              label={t('categoryLabel')}
              required
              options={categories.map((value) => ({ value, label: t(`category.${value}`) }))}
            />
            <TextAreaField
              name="description"
              label={t('description')}
              hint={t('descriptionHint')}
              required
              most={limits.incident}
            />
            <SelectField
              name="evidence.kind"
              label={t('evidence')}
              hint={t('evidenceHint')}
              noneLabel={t('noEvidence')}
              options={evidenceKinds.map((value) => ({
                value,
                label: t(`evidenceKind.${value}`),
              }))}
              onChoose={(value) => {
                if (value) return;
                setValue('evidence.reference', '');
                setValue('evidence.note', '');
              }}
            />
            {evidenceKind ? (
              <>
                <TextField
                  name="evidence.reference"
                  label={t('evidenceReference')}
                  hint={t('evidenceReferenceHint')}
                  required
                  most={limits.evidenceReference}
                />
                <TextAreaField name="evidence.note" label={t('noteLabel')} most={limits.reason} />
              </>
            ) : null}
          </div>
        </Card>
        <Card aria-labelledby="report-next">
          <CardHeader title={t('whatNext')} titleId="report-next" description={t('taskAbout')} />
          <div className="grid gap-5 border-t border-line px-4 py-5 md:px-6">
            <CheckField name="withTask" label={t('withTask')} />
            {withTask && course ? (
              <TaskFields
                sectionId={course.section.id}
                subjectId={course.subject?.id}
                today={today}
                date={occurredOn}
                at="task."
              />
            ) : null}
            <ReviewBy course={course} date={occurredOn} today={today} />
          </div>
        </Card>
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="secondary" size="lg" className="max-sm:flex-1">
            <Link href="/teacher/discipline">{common('cancel')}</Link>
          </Button>
          <Button type="submit" size="lg" loading={isSubmitting} className="max-sm:flex-1">
            {t('report')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

const queryOf = (course: DisciplineCourse | undefined, date: string) => ({
  date,
  ...(course?.subject ? { subjectId: course.subject.id } : {}),
});

/** Only the students who were in this section on that day, and the lessons it had. */
function Roster({ course, date }: { course: DisciplineCourse | undefined; date: string }) {
  const t = useTranslations('Discipline');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const query = useDisciplineCourse(course?.section.id, queryOf(course, date));
  const students = query.data?.students ?? [];
  const lessons = query.data?.lessons ?? [];
  return (
    <>
      {query.error ? (
        <Alert live tone="danger" title={t('rosterFailed')}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-2"
            onClick={() => query.refetch()}
          >
            {t('tryAgain')}
          </Button>
        </Alert>
      ) : null}
      <SelectField
        name="studentId"
        label={t('student')}
        hint={
          !course ? t('courseFirst') : query.data && students.length === 0 ? t('nobody') : undefined
        }
        required
        disabled={students.length === 0}
        options={students.map((student) => ({
          value: student.id,
          label: `${format.number(student.roll)}. ${localized(student.name)}`,
        }))}
      />
      {lessons.length > 0 ? (
        <SelectField
          name="lessonId"
          label={t('lesson')}
          noneLabel={t('outsideLesson')}
          options={lessons.map((lesson) => ({
            value: lesson.id,
            label: `${localized(lesson.period.name)}, ${localized(lesson.subject.name)}, ${dates.hours(lesson.startsAt, lesson.endsAt)}`,
          }))}
        />
      ) : null}
    </>
  );
}

function ReviewBy({
  course,
  date,
  today,
}: {
  course: DisciplineCourse | undefined;
  date: string;
  today: string;
}) {
  const t = useTranslations('Discipline');
  const dates = useDates();
  const query = useDisciplineCourse(course?.section.id, queryOf(course, date));
  const latest = query.data?.reviewByLatest;
  return (
    <DateField
      name="reviewBy"
      label={t('reviewBy')}
      hint={latest ? t('reviewByHint', { date: dates.date(latest) }) : t('courseFirst')}
      min={today}
      max={latest}
      className="sm:max-w-xs"
    />
  );
}
