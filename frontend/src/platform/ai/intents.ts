import type { AiIntent, Permission } from '@/api/types';

/**
 * The only reports the assistant can look up, and the rights that open its records. One is
 * enough for an answer about the records it opens. The page offers what somebody may ask. The API checks the same list again for every question.
 */
export const intentRights: Record<AiIntent, readonly Permission[]> = {
  attendance_summary: ['attendance.report'],
  academic_trends: ['results.view'],
  pending_work: ['attendance.report', 'results.view', 'approvals.view', 'procurement.view'],
  procurement_activity: ['procurement.view'],
};
export const intents = Object.keys(intentRights) as AiIntent[];
