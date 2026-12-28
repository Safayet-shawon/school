import type { ExamRules } from '@/api/types';

/** The choices a school has for each rule of its examinations, in the order they are shown. */
export const examChoices = {
  fractions: ['down', 'half_up'],
  absent: ['incomplete', 'fail', 'zero'],
  gpaMethod: ['equal', 'weighted'],
  gpaRounding: ['half_up', 'down'],
  failedCompulsory: ['fails_overall', 'counts_only'],
} as const satisfies { [Key in keyof ExamRules]?: readonly ExamRules[Key][] };
