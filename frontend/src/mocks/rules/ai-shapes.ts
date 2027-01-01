import { aiLimits, questionKinds } from '@/platform/ai/paper-plan';
import { limits } from '@/shared/academic-planning/limits';
import {
  day,
  flag,
  id,
  list,
  nullable,
  oneOf,
  record,
  submissionKey,
  version,
  whole,
  words,
  type Check,
} from './shape';

/** The requests of the AI workspace, exactly as far as the contract allows them. */
const marks: Check = (value, at, fields) => {
  const good = typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 100;
  if (!good) fields[at] = value === undefined || value === null ? 'required' : 'number';
};

const some =
  (check: Check): Check =>
  (value, at, fields) => {
    if (Array.isArray(value) && value.length === 0) fields[at] = 'required';
    else check(value, at, fields);
  };
const many = (check: Check, most: number, unique = false) =>
  list(check, { most, tooMany: 'too_many', unique });

const key = words(80, { required: true });
const language = oneOf(['en', 'bn']);
const command = { version, submissionKey };
const part = record({ minutes: whole(0, 180), text: words(aiLimits.lessonText) });

const paperConfig = {
  classId: id,
  sectionId: nullable(id),
  subjectId: id,
  chapterIds: some(many(id, aiLimits.chapters, true)),
  examTypeId: nullable(id),
  purpose: oneOf(['class_test', 'model_test', 'assessment', 'examination']),
  examId: nullable(id),
  examSubjectId: nullable(id),
  totalMarks: whole(1, aiLimits.totalMarks),
  minutes: whole(5, 480),
  difficulty: oneOf(['easy', 'medium', 'hard', 'mixed']),
  language,
  instructions: words(limits.guideline),
  parts: some(
    many(
      record({ kind: oneOf(questionKinds), count: whole(1, aiLimits.partCount), marksEach: marks }),
      5,
    ),
  ),
};

const item = record({
  id: key,
  kind: oneOf(questionKinds),
  chapterId: nullable(id),
  topic: words(limits.name, { required: true }),
  difficulty: oneOf(['easy', 'medium', 'hard']),
  marks,
  text: words(limits.question, { required: true }),
  options: many(words(limits.option, { required: true }), 8),
});

const lessonConfig = {
  sectionId: id,
  subjectId: id,
  teacherId: id,
  chapterId: id,
  topicIds: some(many(id, 10, true)),
  date: day,
  minutes: whole(20, 180),
  language,
  objectives: words(500),
  approach: oneOf(['discussion', 'inquiry', 'group_work', 'demonstration', 'practice']),
  materials: words(500),
  assessment: oneOf(['oral_questions', 'exit_ticket', 'short_quiz', 'observation']),
  homework: oneOf(['none', 'practice', 'reading', 'project']),
};

const lessonContent = record({
  title: words(limits.name, { required: true }),
  objectives: words(limits.objectives),
  introduction: part,
  steps: some(
    many(
      record({
        title: words(limits.name, { required: true }),
        minutes: whole(1, 180),
        teacher: words(aiLimits.lessonText),
        students: words(aiLimits.lessonText),
      }),
      8,
    ),
  ),
  assessment: part,
  materials: words(limits.materials),
  support: words(400),
  homework: words(400),
});

export const reportKeys = [
  'summary',
  'attendance',
  'progress',
  'homework',
  'achievements',
  'follow_up',
  'comment',
] as const;
export const intents = [
  'attendance_summary',
  'academic_trends',
  'pending_work',
  'procurement_activity',
] as const;

export const aiShapes = {
  settings: {
    version,
    personalLimit: whole(0, 10_000),
    institutionLimit: whole(0, 100_000),
    scenario: oneOf(['normal', 'failure_first', 'timeout_first']),
  },
  cancellation: { attempt: whole(1, Number.MAX_SAFE_INTEGER) },
  retry: { attempt: whole(1, Number.MAX_SAFE_INTEGER), submissionKey },
  command,
  item: { ...command, itemId: key },
  restore: { ...command, number: whole(1, Number.MAX_SAFE_INTEGER) },
  paperJob: { submissionKey, ...paperConfig },
  paper: {
    ...command,
    title: words(limits.name, { required: true }),
    minutes: whole(5, 480),
    instructions: words(limits.guideline),
    sections: some(
      many(
        record({
          id: key,
          title: words(limits.name, { required: true }),
          instructions: words(limits.reason),
          items: many(item, 100),
        }),
        12,
      ),
    ),
  },
  answers: {
    ...command,
    answers: some(
      many(
        record({
          itemId: key,
          correct: nullable(whole(0, 7)),
          answer: words(limits.question),
          guideline: words(limits.guideline),
        }),
        300,
      ),
    ),
  },
  bank: { ...command, itemIds: some(many(key, 300, true)) },
  examPaper: { ...command, examId: id, examSubjectId: id },
  lessonJob: { submissionKey, ...lessonConfig },
  lesson: { ...command, content: lessonContent },
  lessonPlan: { ...command, alongside: flag },
  reportJob: {
    submissionKey,
    sectionId: id,
    studentIds: some(many(id, aiLimits.students, true)),
    period: oneOf(['week', 'month']),
    on: day,
  },
  report: {
    ...command,
    sections: some(
      many(
        record({
          key: oneOf(reportKeys),
          text: record({ en: words(aiLimits.reportText), bn: words(aiLimits.reportText) }),
        }),
        7,
      ),
    ),
  },
  withdrawal: { ...command, reason: words(limits.reason, { required: true }) },
  question: {
    submissionKey,
    question: words(aiLimits.question, { required: true }),
    intent: nullable(oneOf(intents)),
    from: day,
    to: day,
  },
  answerReport: { submissionKey },
} satisfies Record<string, Record<string, Check>>;
