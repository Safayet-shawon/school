import type { ExamOptions } from '@/api/types';

export const questionKinds = ['mcq', 'short', 'descriptive', 'creative', 'practical'] as const;
export const difficulties = ['easy', 'medium', 'hard'] as const;

/** Each subject once and each class once, whatever the plan combines them to. */
export const choicesOf = (options: ExamOptions | undefined) => ({
  subjects: [
    ...new Map((options?.subjects ?? []).map(({ subject }) => [subject.id, subject])).values(),
  ],
  classes: options?.classes ?? [],
});
