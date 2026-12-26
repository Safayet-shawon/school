import type { PolicyKind } from '@/api/types';
import type { Dataset } from './types';

/** The newest revision that has started. One saved for a later date waits for it. */
export const currentPolicy = (data: Dataset, kind: PolicyKind, today: string) =>
  data.policies[kind].find((item) => item.effectiveFrom <= today) ?? data.policies[kind].at(-1)!;
