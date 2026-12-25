import { api } from '../client';
import type { ApprovalDecision, ApprovalStatus } from '../types';

export interface ApprovalQuery {
  status: ApprovalStatus;
  page: number;
  pageSize: number;
}

export const approvalsService = {
  list: (query: ApprovalQuery, signal?: AbortSignal) => api.get('/approvals', { query, signal }),
  decide: (approvalId: string, body: ApprovalDecision) =>
    api.post('/approvals/{approvalId}/decision', { path: { approvalId }, body }),
};
