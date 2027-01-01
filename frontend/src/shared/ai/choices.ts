import type { AiCourse, NamedRef } from '@/api/types';

/** Each class, section or subject once, in the order of the list. */
export const once = (rows: readonly NamedRef[]) => [
  ...new Map(rows.map((row) => [row.id, row])).values(),
];

export const coursesWith = (
  courses: readonly AiCourse[],
  { classId, sectionId, subjectId }: { classId?: string; sectionId?: string; subjectId?: string },
) =>
  courses.filter(
    (course) =>
      (!classId || course.class.id === classId) &&
      (!sectionId || course.section.id === sectionId) &&
      (!subjectId || course.subject.id === subjectId),
  );

export const difficulties = ['mixed', 'easy', 'medium', 'hard'] as const;
export const purposes = ['class_test', 'model_test', 'assessment', 'examination'] as const;
export const languages = ['bn', 'en'] as const;
