import { api } from '../client';
import type {
  AssetAssignInput,
  AssetCategoryChange,
  AssetCategoryInput,
  AssetChangeInput,
  AssetCondition,
  AssetCostInput,
  AssetDisposalInput,
  AssetDisposalStatus,
  AssetDocumentInput,
  AssetEventKind,
  AssetExportRequest,
  AssetFindingInput,
  AssetIncidentInput,
  AssetMaintenanceDone,
  AssetMaintenanceInput,
  AssetMaintenanceKind,
  AssetMaintenanceStart,
  AssetMaintenanceStatus,
  AssetManualInput,
  AssetMethod,
  AssetRecoveryInput,
  AssetResolutionInput,
  AssetReturnInput,
  AssetSettingsInput,
  AssetSourceInput,
  AssetStatus,
  AssetTransferInput,
  AssetVerificationInput,
  AssetVerificationStatus,
  Department,
  FinanceCommand,
  FinanceDecision,
  FinanceReasonCommand,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
  q?: string;
}
export interface AssetQuery extends Paging {
  status?: AssetStatus;
  custody?: 'assigned' | 'unassigned';
  categoryId?: string;
  department?: Department;
  campusId?: string;
  roomId?: string;
  condition?: AssetCondition;
  method?: AssetMethod;
  custodianId?: string;
  verification?: 'due';
  sort?: 'tag' | 'name' | 'newest' | 'value';
}
export interface AssetSourceQuery extends Paging {
  state?: 'open' | 'done';
}
export interface AssetEventQuery extends Paging {
  kind?: AssetEventKind;
  from?: string;
  to?: string;
}
export interface AssetMaintenanceQuery extends Paging {
  status?: AssetMaintenanceStatus | 'open';
  kind?: AssetMaintenanceKind;
}
export interface AssetVerificationQuery extends Omit<Paging, 'q'> {
  status?: AssetVerificationStatus;
}
export interface AssetLineQuery extends Paging {
  show?: 'waiting' | 'found' | 'missing' | 'damaged' | 'unresolved';
}
export interface AssetDisposalQuery extends Paging {
  status?: AssetDisposalStatus;
}

type Signal = AbortSignal;
const asset = (assetId: string) => ({ path: { assetId } });
const job = (jobId: string) => ({ path: { jobId } });
const check = (verificationId: string) => ({ path: { verificationId } });
const disposal = (disposalId: string) => ({ path: { disposalId } });

/** What the school owns, from its registration to its disposal. */
export const assetsService = {
  overview: (signal?: Signal) => api.get('/assets/overview', { signal }),
  setup: (signal?: Signal) => api.get('/assets/setup', { signal }),
  changeSettings: (body: AssetSettingsInput) => api.put('/assets/settings', { body }),
  addCategory: (body: AssetCategoryInput) => api.post('/assets/categories', { body }),
  changeCategory: (categoryId: string, body: AssetCategoryChange) =>
    api.put('/assets/categories/{categoryId}', { path: { categoryId }, body }),
  custodians: (query: Paging, signal?: Signal) => api.get('/assets/custodians', { query, signal }),

  sources: (query: AssetSourceQuery, signal?: Signal) =>
    api.get('/assets/sources', { query, signal }),
  register: (body: AssetSourceInput) => api.post('/assets/registrations', { body }),
  registerByHand: (body: AssetManualInput) => api.post('/assets/records', { body }),

  records: (query: AssetQuery, signal?: Signal) => api.get('/assets/records', { query, signal }),
  record: (id: string, signal?: Signal) =>
    api.get('/assets/records/{assetId}', { ...asset(id), signal }),
  change: (id: string, body: AssetChangeInput) =>
    api.put('/assets/records/{assetId}', { ...asset(id), body }),
  correctCost: (id: string, body: AssetCostInput) =>
    api.post('/assets/records/{assetId}/cost', { ...asset(id), body }),
  addDocument: (id: string, body: AssetDocumentInput) =>
    api.post('/assets/records/{assetId}/documents', { ...asset(id), body }),
  assign: (id: string, body: AssetAssignInput) =>
    api.post('/assets/records/{assetId}/assignment', { ...asset(id), body }),
  takeBack: (id: string, body: AssetReturnInput) =>
    api.post('/assets/records/{assetId}/return', { ...asset(id), body }),
  transfer: (id: string, body: AssetTransferInput) =>
    api.post('/assets/records/{assetId}/transfer', { ...asset(id), body }),
  reportIncident: (id: string, body: AssetIncidentInput) =>
    api.post('/assets/records/{assetId}/incidents', { ...asset(id), body }),
  recover: (id: string, body: AssetRecoveryInput) =>
    api.post('/assets/records/{assetId}/recovery', { ...asset(id), body }),
  events: (query: AssetEventQuery, signal?: Signal) => api.get('/assets/events', { query, signal }),

  mine: (signal?: Signal) => api.get('/assets/mine', { signal }),
  acknowledge: (id: string, body: FinanceCommand) =>
    api.post('/assets/mine/{assetId}/acknowledgment', { ...asset(id), body }),

  maintenance: (query: AssetMaintenanceQuery, signal?: Signal) =>
    api.get('/assets/maintenance', { query, signal }),
  planWork: (body: AssetMaintenanceInput) => api.post('/assets/maintenance', { body }),
  startWork: (id: string, body: AssetMaintenanceStart) =>
    api.post('/assets/maintenance/{jobId}/start', { ...job(id), body }),
  finishWork: (id: string, body: AssetMaintenanceDone) =>
    api.post('/assets/maintenance/{jobId}/completion', { ...job(id), body }),
  cancelWork: (id: string, body: FinanceReasonCommand) =>
    api.post('/assets/maintenance/{jobId}/cancellation', { ...job(id), body }),

  verifications: (query: AssetVerificationQuery, signal?: Signal) =>
    api.get('/assets/verifications', { query, signal }),
  verification: (id: string, signal?: Signal) =>
    api.get('/assets/verifications/{verificationId}', { ...check(id), signal }),
  lines: (id: string, query: AssetLineQuery, signal?: Signal) =>
    api.get('/assets/verifications/{verificationId}/lines', { ...check(id), query, signal }),
  startCheck: (body: AssetVerificationInput) => api.post('/assets/verifications', { body }),
  mark: (id: string, body: AssetFindingInput) =>
    api.post('/assets/verifications/{verificationId}/findings', { ...check(id), body }),
  finishCheck: (id: string, body: FinanceCommand) =>
    api.post('/assets/verifications/{verificationId}/finish', { ...check(id), body }),
  settle: (id: string, body: AssetResolutionInput) =>
    api.post('/assets/verifications/{verificationId}/resolutions', { ...check(id), body }),
  cancelCheck: (id: string, body: FinanceReasonCommand) =>
    api.post('/assets/verifications/{verificationId}/cancellation', { ...check(id), body }),

  disposals: (query: AssetDisposalQuery, signal?: Signal) =>
    api.get('/assets/disposals', { query, signal }),
  askDisposal: (body: AssetDisposalInput) => api.post('/assets/disposals', { body }),
  decideDisposal: (id: string, body: FinanceDecision) =>
    api.post('/assets/disposals/{disposalId}/decision', { ...disposal(id), body }),
  completeDisposal: (id: string, body: FinanceReasonCommand) =>
    api.post('/assets/disposals/{disposalId}/completion', { ...disposal(id), body }),
  cancelDisposal: (id: string, body: FinanceReasonCommand) =>
    api.post('/assets/disposals/{disposalId}/cancellation', { ...disposal(id), body }),

  exportReport: (body: AssetExportRequest) => api.post('/assets/exports', { body }),
};
