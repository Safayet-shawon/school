import type { DisciplineCategory } from '@/api/types';

/** Neutral names for what happened. None of them says what somebody is like. */
export const categories = [
  'punctuality',
  'homework',
  'classroom_conduct',
  'respect_and_safety',
  'property',
  'device_use',
  'uniform',
  'other',
] as const satisfies readonly DisciplineCategory[];
