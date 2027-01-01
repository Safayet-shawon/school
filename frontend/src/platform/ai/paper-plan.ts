import type { AiPaperConfig, AiPaperPart, QuestionKind } from '@/api/types';
import { compare, exact, rounded, sum, times } from '@/platform/examinations/exact';

/**
 * The arithmetic of a paper that is being planned. The form shows it while somebody types, and the
 * API asks the same questions again, because a form proves nothing.
 */
export const questionKinds = [
  'mcq',
  'short',
  'descriptive',
  'creative',
  'practical',
] as const satisfies readonly QuestionKind[];

export const aiLimits = {
  questions: 100,
  partCount: 40,
  chapters: 12,
  totalMarks: 200,
  question: 500,
  lessonText: 300,
  reportText: 1500,
  students: 10,
  /** The longest period insights, suggestions and answers look at. */
  days: 93,
} as const;

/** A question of one kind is worth at least and at most this much. */
const range: Record<QuestionKind, readonly [low: number, high: number]> = {
  mcq: [0.25, 5],
  short: [1, 10],
  descriptive: [2, 30],
  creative: [4, 30],
  practical: [2, 50],
};
export const marksRange = (kind: QuestionKind) => range[kind];

const good = (value: number) => Number.isFinite(value) && value > 0;
const twoDecimals = (value: number) => Number(value.toFixed(2)) === value;

export const marksOfPart = ({ count, marksEach }: Pick<AiPaperPart, 'count' | 'marksEach'>) =>
  good(count) && good(marksEach) ? rounded(times(exact(count), exact(marksEach)), 2, 'down') : 0;

export const sameMarks = (a: number, b: number) => compare(exact(a), exact(b)) === 0;
export const addMarks = (values: readonly number[]) => rounded(sum(values.map(exact)), 2, 'down');

export const plannedMarks = (parts: readonly AiPaperPart[]) => addMarks(parts.map(marksOfPart));
export const plannedQuestions = (parts: readonly AiPaperPart[]) =>
  parts.reduce((total, { count }) => total + (good(count) ? count : 0), 0);

/** What is impossible about a plan, by the field that has to change. */
export function planProblems(
  config: Pick<AiPaperConfig, 'parts' | 'totalMarks'>,
  practical: boolean,
): Record<string, string> {
  const fields: Record<string, string> = {};
  config.parts.forEach(({ kind, marksEach }, index) => {
    const at = `parts.${index}`;
    const [low, high] = range[kind];
    if (config.parts.findIndex((part) => part.kind === kind) !== index)
      fields[`${at}.kind`] = 'twice';
    else if (kind === 'practical' && !practical) fields[`${at}.kind`] = 'no_practical';
    if (!twoDecimals(marksEach)) fields[`${at}.marksEach`] = 'precision';
    else if (marksEach < low || marksEach > high) fields[`${at}.marksEach`] = 'marks_range';
  });
  if (plannedQuestions(config.parts) > aiLimits.questions) fields.parts = 'too_many_questions';
  if (!sameMarks(plannedMarks(config.parts), config.totalMarks)) fields.totalMarks = 'parts_differ';
  return fields;
}
