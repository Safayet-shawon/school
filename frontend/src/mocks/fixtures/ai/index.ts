import type { AiData } from '../../data/ai/types';

/**
 * Nobody has used the AI demonstration yet. The limits are invented as well: they show how a
 * school would be protected and are no price and no promise.
 */
export const noAi = (): AiData => ({
  aiSettings: { version: 1, personalLimit: 60, institutionLimit: 600, scenario: 'normal' },
  aiJobs: [],
  aiDrafts: [],
  aiConversations: [],
  aiRequests: [],
});
