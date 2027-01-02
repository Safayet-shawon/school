import { api } from '../client';
import type {
  ApprovalCentreKind,
  ApprovalDomain,
  ApprovalState,
  LeadershipArea,
  LeadershipExportRequest,
  LeadershipPeriod,
} from '../types';

export interface LeadershipQuery {
  period?: LeadershipPeriod;
  from?: string;
  to?: string;
  sectionId?: string;
}
export interface ApprovalCentreQuery {
  state?: ApprovalState;
  domain?: ApprovalDomain;
  q?: string;
  page: number;
  pageSize: number;
}

/** Figures and decisions for the heads of the school. The API decides what each of them sees. */
export const leadershipService = {
  overview: (query: LeadershipQuery, signal?: AbortSignal) =>
    api.get('/leadership/overview', { query, signal }),
  report: (area: LeadershipArea, query: LeadershipQuery, signal?: AbortSignal) =>
    api.get('/leadership/reports/{area}', { path: { area }, query, signal }),
  exportReport: (body: LeadershipExportRequest) => api.post('/leadership/exports', { body }),
  approvals: (query: ApprovalCentreQuery, signal?: AbortSignal) =>
    api.get('/approval-centre', { query, signal }),
  approval: (kind: ApprovalCentreKind, recordId: string, signal?: AbortSignal) =>
    api.get('/approval-centre/{kind}/{recordId}', { path: { kind, recordId }, signal }),
};
