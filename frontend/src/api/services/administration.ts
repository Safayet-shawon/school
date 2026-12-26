import { api } from '../client';
import type {
  AccessRequest,
  AssignmentStatus,
  AuditAction,
  AuditResource,
  ImportRequest,
  InstitutionPreferences,
  InstitutionProfile,
  MemberInput,
  MemberStatus,
  MemberStatusChange,
  MemberUpdate,
  PolicyKind,
  PolicyUpdate,
  RoleId,
  RoleUpdate,
  Theme,
  UserCategory,
  WorkspaceId,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

export const settingsService = {
  get: (signal?: AbortSignal) => api.get('/institution/settings', { signal }),
  saveProfile: (body: { version: number; profile: InstitutionProfile }) =>
    api.put('/institution/profile', { body }),
  saveBranding: (body: { version: number; theme: Theme }) =>
    api.put('/institution/branding', { body }),
  savePreferences: (body: { version: number; preferences: InstitutionPreferences }) =>
    api.put('/institution/preferences', { body }),
  saveModules: (body: { version: number; enabledWorkspaces: WorkspaceId[] }) =>
    api.put('/institution/modules', { body }),
};

export const policiesService = {
  list: (signal?: AbortSignal) => api.get('/policies', { signal }),
  save: (policyKind: PolicyKind, body: PolicyUpdate) =>
    api.put('/policies/{policyKind}', { path: { policyKind }, body }),
};

export interface MemberQuery extends Paging {
  q?: string;
  status?: MemberStatus;
  category?: UserCategory;
  role?: RoleId;
  assignable?: boolean;
}

export const membersService = {
  list: (query: MemberQuery, signal?: AbortSignal) => api.get('/members', { query, signal }),
  get: (memberId: string, signal?: AbortSignal) =>
    api.get('/members/{memberId}', { path: { memberId }, signal }),
  linkable: (q: string | undefined, signal?: AbortSignal) =>
    api.get('/members/linkable', { query: { q }, signal }),
  create: (body: MemberInput) => api.post('/members', { body }),
  update: (memberId: string, body: MemberUpdate) =>
    api.put('/members/{memberId}', { path: { memberId }, body }),
  setStatus: (memberId: string, body: MemberStatusChange) =>
    api.post('/members/{memberId}/status', { path: { memberId }, body }),
  resetCredentials: (memberId: string, reason: string) =>
    api.post('/members/{memberId}/credential-resets', { path: { memberId }, body: { reason } }),
};

export interface AssignmentQuery extends Paging {
  q?: string;
  kind?: 'all' | 'role' | 'delegation';
  status?: AssignmentStatus;
  role?: RoleId;
}

export const accessService = {
  roles: (signal?: AbortSignal) => api.get('/access/roles', { signal }),
  saveRole: (roleId: RoleId, body: RoleUpdate) =>
    api.put('/access/roles/{roleId}', { path: { roleId }, body }),
  assignments: (query: AssignmentQuery, signal?: AbortSignal) =>
    api.get('/access/assignments', { query, signal }),
  preview: (body: AccessRequest) => api.post('/access/preview', { body }),
  grant: (body: AccessRequest) => api.post('/access/assignments', { body }),
  revoke: (assignmentId: string, reason: string) =>
    api.post('/access/assignments/{assignmentId}/revoke', {
      path: { assignmentId },
      body: { reason },
    }),
};

/** Records of the school's setup, or of its students. Each needs a right of its own. */
export type ImportSubject = 'setup' | 'students';

export const importsService = {
  list: (query: Paging & { about: ImportSubject }, signal?: AbortSignal) =>
    api.get('/imports', { query, signal }),
  preview: (body: ImportRequest) => api.post('/imports/preview', { body }),
  run: (body: ImportRequest) => api.post('/imports', { body }),
};

export interface AuditQuery extends Paging {
  q?: string;
  action?: AuditAction;
  resource?: AuditResource;
  resourceId?: string;
  actorId?: string;
  from?: string;
  to?: string;
}

export const auditService = {
  list: (query: AuditQuery, signal?: AbortSignal) => api.get('/audit', { query, signal }),
};
