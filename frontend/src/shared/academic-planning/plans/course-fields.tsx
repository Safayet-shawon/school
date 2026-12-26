'use client';

import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';
import type { LessonPlan, Homework, PlanningOptions } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { SelectField, TwoColumns } from '@/shared/forms/fields';

export type Course = PlanningOptions['courses'][number];

/** A section and one of its subjects are chosen together, because they only make sense together. */
export const courseKey = (sectionId: string, subjectId: string) => `${sectionId} ${subjectId}`;
export const courseIds = (key: string) => {
  const [sectionId = '', subjectId = ''] = key.split(' ');
  return { sectionId, subjectId };
};
export const findCourse = (courses: readonly Course[], key: string) =>
  courses.find((item) => courseKey(item.section.id, item.subject.id) === key);

/** The teacher who is meant when nobody was chosen yet: the caller, or the only one there is. */
export const usualTeacher = (course: Course | undefined, userId: string) =>
  course?.teachers.find((item) => item.id === userId)?.id ??
  (course?.teachers.length === 1 ? course.teachers[0]!.id : '');

export function CourseFields({
  courses,
  userId,
  before,
  onCourse,
}: {
  courses: readonly Course[];
  userId: string;
  /** A saved plan may name a course or chapter that is no longer offered. */
  before?: LessonPlan | Homework | null;
  onCourse?: () => void;
}) {
  const t = useTranslations('Planning.plans');
  const localized = useLocalized();
  const { watch, setValue } = useFormContext<{
    course: string;
    teacherId: string;
    chapterId: string | null;
  }>();
  const course = findCourse(courses, watch('course'));
  const own = before && courseKey(before.section.id, before.subject.id);
  const options = courses.map((item) => ({
    value: courseKey(item.section.id, item.subject.id),
    label: `${localized(item.section.name)}, ${localized(item.subject.name)}`,
  }));
  if (own && !findCourse(courses, own)) {
    options.unshift({
      value: own,
      label: `${localized(before.section.name)}, ${localized(before.subject.name)}`,
    });
  }
  const chapters = (course?.chapters ?? []).map((item) => ({
    value: item.id,
    label: localized(item.title),
  }));
  const kept = watch('course') === own ? before?.chapter : null;
  if (kept && !chapters.some((item) => item.value === kept.id)) {
    chapters.unshift({ value: kept.id, label: localized(kept.title) });
  }
  return (
    <>
      <SelectField
        name="course"
        label={t('course')}
        required
        options={options}
        onChoose={(value) => {
          setValue('teacherId', usualTeacher(findCourse(courses, value ?? ''), userId));
          setValue('chapterId', null);
          onCourse?.();
        }}
      />
      <TwoColumns>
        <SelectField
          name="teacherId"
          label={t('teacher')}
          required
          options={(course?.teachers ?? (before ? [before.teacher] : [])).map((item) => ({
            value: item.id,
            label: localized(item.name),
          }))}
        />
        <SelectField
          name="chapterId"
          label={t('chapter')}
          noneLabel={t('noChapter')}
          hint={course && chapters.length === 0 ? t('noSyllabus') : undefined}
          options={chapters}
          onChoose={onCourse}
        />
      </TwoColumns>
    </>
  );
}
