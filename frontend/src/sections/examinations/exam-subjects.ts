import type { ExamComponent, ExamOptions, ExamSubjectInput } from '@/api/types';

export const partKinds = ['theory', 'mcq', 'practical', 'oral', 'assignment', 'other'] as const;

/** First names of the parts. They are stored in both languages, whichever one is on screen. */
const partNames: Record<ExamComponent['kind'], ExamComponent['name']> = {
  theory: { en: 'Written', bn: 'লিখিত' },
  mcq: { en: 'Multiple choice', bn: 'বহুনির্বাচনি' },
  practical: { en: 'Practical', bn: 'ব্যবহারিক' },
  oral: { en: 'Oral', bn: 'মৌখিক' },
  assignment: { en: 'Assignment', bn: 'অ্যাসাইনমেন্ট' },
  other: { en: '', bn: '' },
};
export const nameOfPart = (kind: ExamComponent['kind']) => ({ ...partNames[kind] });

/** An ID of its own for a new part. Numbers of parts that were removed are not used again. */
export function newPart(
  subject: Pick<ExamSubjectInput, 'id' | 'components'>,
  kind: ExamComponent['kind'],
  maxMarks: number,
): ExamComponent {
  const taken = subject.components.map(({ id }) => Number(id.split('_p').at(-1)) || 0);
  return {
    id: `${subject.id}_p${Math.max(0, ...taken) + 1}`,
    name: nameOfPart(kind),
    kind,
    maxMarks,
    passMarks: null,
    weight: 0,
  };
}

type Course = ExamOptions['subjects'][number];

/** The marks the subject list already knows are only a start. The school sets its own. */
export function subjectOf(course: Course, sectionIds: string[]): ExamSubjectInput {
  const subject: ExamSubjectInput = {
    id: `${course.classId}_${course.subject.id}`,
    subjectId: course.subject.id,
    classId: course.classId,
    sectionIds,
    optional: course.optional,
    weight: 1,
    passPercent: null,
    combine: 'marks',
    components: [],
  };
  if (course.theoryMarks > 0 || course.practicalMarks === 0) {
    subject.components.push(newPart(subject, 'theory', course.theoryMarks || 100));
  }
  if (course.practicalMarks > 0) {
    subject.components.push(newPart(subject, 'practical', course.practicalMarks));
  }
  return subject;
}

/** Everything the plan teaches in the chosen sections. */
export const coursesFor = (options: ExamOptions, yearId: string, sectionIds: readonly string[]) =>
  options.subjects
    .filter((course) => course.yearId === yearId)
    .flatMap((course) => {
      const own = course.sectionIds.filter((id) => sectionIds.includes(id));
      return own.length > 0 ? [{ course, sectionIds: own }] : [];
    });

/**
 * The subjects after other sections were chosen. What was set up already stays as it is, and a
 * subject somebody took out does not come back while its class was there before.
 */
export function subjectsAfter(
  options: ExamOptions,
  yearId: string,
  sectionIds: readonly string[],
  before: readonly ExamSubjectInput[],
  classesBefore: ReadonlySet<string>,
): ExamSubjectInput[] {
  return coursesFor(options, yearId, sectionIds).flatMap(({ course, sectionIds: own }) => {
    const known = before.find(
      (row) => row.classId === course.classId && row.subjectId === course.subject.id,
    );
    if (known) return { ...known, sectionIds: own };
    return classesBefore.has(course.classId) ? [] : subjectOf(course, own);
  });
}

/** Gives other subjects the same parts and rules, each with IDs of its own. */
export const withPartsOf = (from: ExamSubjectInput, to: ExamSubjectInput): ExamSubjectInput => ({
  ...to,
  combine: from.combine,
  passPercent: from.passPercent,
  components: from.components.map((part, index) => ({ ...part, id: `${to.id}_p${index + 1}` })),
});
