'use client';

import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { planningService } from '@/api/services/planning';
import type { LessonPlan, PlanningOptions } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useWorkspace } from '@/platform/workspace-context';
import { isCalendarDay } from '@/shared/calendar-day';
import {
  ChecksField,
  DateField,
  NumberField,
  SelectField,
  TextAreaField,
  TextField,
  TwoColumns,
} from '@/shared/forms/fields';
import { choice, day, ids, maybe, optionalText, text, whole } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { lengthOf } from '@/shared/school-time';
import { limits } from '../limits';
import { useChange, useSchedule } from '../queries';
import { CourseFields, courseIds, courseKey, findCourse, usualTeacher } from './course-fields';

const schema = z.object({
  title: text(120),
  course: choice(),
  teacherId: choice(),
  chapterId: maybe(),
  topicIds: ids(),
  date: day(),
  lessonId: maybe(),
  durationMinutes: whole(5, 240),
  objectives: text(limits.objectives),
  activities: optionalText(limits.activities),
  materials: optionalText(limits.materials),
  notes: optionalText(limits.planNotes),
});
type Values = z.infer<typeof schema>;

interface LessonPlanFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: PlanningOptions;
  plan: LessonPlan | null;
  /** The course and day the list is showing, so a new plan starts there. */
  start: { course?: string; date?: string };
}

export function LessonPlanForm({ open, onOpenChange, options, plan, start }: LessonPlanFormProps) {
  const t = useTranslations('Planning.plans');
  const userId = useWorkspace().session.user.id;
  const save = useChange(({ course, ...values }: Values) => {
    const body = { ...values, ...courseIds(course) };
    return plan
      ? planningService.savePlan(plan.id, { ...body, version: plan.version })
      : planningService.createPlan(body);
  });
  const course =
    start.course ??
    (options.courses.length === 1
      ? courseKey(options.courses[0]!.section.id, options.courses[0]!.subject.id)
      : '');
  const values: Values = plan
    ? {
        title: plan.title,
        course: courseKey(plan.section.id, plan.subject.id),
        teacherId: plan.teacher.id,
        chapterId: plan.chapter?.id ?? null,
        topicIds: plan.topics.map((topic) => topic.id),
        date: plan.date,
        lessonId: plan.lesson?.id ?? null,
        durationMinutes: plan.durationMinutes,
        objectives: plan.objectives,
        activities: plan.activities,
        materials: plan.materials,
        notes: plan.notes,
      }
    : {
        title: '',
        course,
        teacherId: usualTeacher(findCourse(options.courses, course), userId),
        chapterId: null,
        topicIds: [],
        date: start.date ?? '',
        lessonId: null,
        durationMinutes: 40,
        objectives: '',
        activities: '',
        materials: '',
        notes: '',
      };
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t(plan ? 'editPlan' : 'newPlan')}
      description={t(plan?.status === 'published' ? 'publishedBody' : 'draftBody')}
      schema={schema}
      values={values}
      submitLabel={plan ? undefined : t('saveDraft')}
      onSubmit={async (next) => {
        await save.mutateAsync(next);
        toast.success(t('planSaved'));
      }}
    >
      <Fields options={options} plan={plan} userId={userId} />
    </FormDrawer>
  );
}

function Fields({
  options,
  plan,
  userId,
}: {
  options: PlanningOptions;
  plan: LessonPlan | null;
  userId: string;
}) {
  const t = useTranslations('Planning.plans');
  const localized = useLocalized();
  const dates = useDates();
  const { watch, setValue } = useFormContext<Values>();
  const [key, date, chapterId] = watch(['course', 'date', 'chapterId']);
  const { sectionId, subjectId } = courseIds(key);
  const ready = Boolean(sectionId) && isCalendarDay(date);
  const query = useSchedule(
    { from: date, to: date, ...(sectionId ? { sectionId } : {}) },
    { enabled: ready },
  );
  const lessons =
    ready && !query.isPlaceholderData
      ? (query.data?.days[0]?.lessons ?? []).filter(
          (item) =>
            item.date === date && item.section.id === sectionId && item.subject.id === subjectId,
        )
      : [];
  const chapter = findCourse(options.courses, key)?.chapters.find((item) => item.id === chapterId);
  const topics = chapter?.topics ?? (plan?.chapter?.id === chapterId ? plan?.topics : []) ?? [];
  return (
    <>
      <CourseFields
        courses={options.courses}
        userId={userId}
        before={plan}
        onCourse={() => {
          setValue('topicIds', []);
          setValue('lessonId', null);
        }}
      />
      {topics.length > 0 ? (
        <ChecksField
          name="topicIds"
          label={t('topics')}
          options={topics.map((topic) => ({ value: topic.id, label: localized(topic.title) }))}
        />
      ) : null}
      <TextField name="title" label={t('planTitle')} required />
      <TwoColumns>
        <DateField name="date" label={t('date')} />
        <SelectField
          name="lessonId"
          label={t('lesson')}
          noneLabel={t('noLesson')}
          hint={ready && query.isSuccess && lessons.length === 0 ? t('noLessonThatDay') : undefined}
          options={lessons.map((item) => ({
            value: item.id,
            label: localized(item.period.name),
            detail: dates.hours(item.startsAt, item.endsAt),
          }))}
          onChoose={(id) => {
            const lesson = lessons.find((item) => item.id === id);
            if (lesson) setValue('durationMinutes', lengthOf(lesson));
          }}
        />
      </TwoColumns>
      <NumberField name="durationMinutes" label={t('duration')} min={5} max={240} />
      <TextAreaField name="objectives" label={t('objectives')} required most={limits.objectives} />
      <TextAreaField name="activities" label={t('activities')} most={limits.activities} />
      <TextAreaField name="materials" label={t('materials')} most={limits.materials} />
      <TextAreaField name="notes" label={t('notes')} most={limits.planNotes} />
    </>
  );
}
