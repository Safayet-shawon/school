import { api } from '../client';
import type {
  AchievementInput,
  DocumentCheck,
  EnrollmentCorrection,
  GuardianLinkInput,
  GuardianLinkStatus,
  GuardianRevocation,
  GuardianState,
  GuardianVerification,
  PromotionInput,
  PromotionStatus,
  PromotionUpdate,
  RegistrationStatus,
  StatusChange,
  StudentCorrection,
  StudentDocumentInput,
  StudentEnrollmentInput,
  StudentSort,
  StudentStatus,
  VersionedReason,
  VersionOnly,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

export interface StudentQuery extends Paging {
  q?: string;
  yearId?: string;
  classId?: string;
  groupId?: string;
  shiftId?: string;
  campusId?: string;
  sectionId?: string;
  status?: StudentStatus;
  registration?: RegistrationStatus;
  guardian?: GuardianState;
  sort?: StudentSort;
}

const one = (studentId: string) => ({ path: { studentId } });

export const studentsService = {
  list: (query: StudentQuery, signal?: AbortSignal) => api.get('/students', { query, signal }),
  get: (studentId: string, signal?: AbortSignal) =>
    api.get('/students/{studentId}', { ...one(studentId), signal }),
  registration: (studentId: string, signal?: AbortSignal) =>
    api.get('/students/{studentId}/registration', { ...one(studentId), signal }),
  history: (studentId: string, query: Paging, signal?: AbortSignal) =>
    api.get('/students/{studentId}/history', { ...one(studentId), query, signal }),
  correct: (studentId: string, body: StudentCorrection) =>
    api.put('/students/{studentId}', { ...one(studentId), body }),
  setStatus: (studentId: string, body: StatusChange) =>
    api.post('/students/{studentId}/status', { ...one(studentId), body }),
  enroll: (studentId: string, body: StudentEnrollmentInput) =>
    api.post('/students/{studentId}/enrollments', { ...one(studentId), body }),
  correctEnrollment: (studentId: string, enrollmentId: string, body: EnrollmentCorrection) =>
    api.put('/students/{studentId}/enrollments/{enrollmentId}', {
      path: { studentId, enrollmentId },
      body,
    }),
  addDocument: (studentId: string, body: StudentDocumentInput) =>
    api.post('/students/{studentId}/documents', { ...one(studentId), body }),
  checkDocument: (studentId: string, documentId: string, body: DocumentCheck) =>
    api.post('/students/{studentId}/documents/{documentId}', {
      path: { studentId, documentId },
      body,
    }),
  addAchievement: (studentId: string, body: AchievementInput) =>
    api.post('/students/{studentId}/achievements', { ...one(studentId), body }),
  withdrawAchievement: (studentId: string, achievementId: string, body: VersionedReason) =>
    api.post('/students/{studentId}/achievements/{achievementId}/withdraw', {
      path: { studentId, achievementId },
      body,
    }),
  addGuardian: (studentId: string, body: GuardianLinkInput) =>
    api.post('/students/{studentId}/guardian-links', { ...one(studentId), body }),
};

export interface GuardianQuery extends Paging {
  q?: string;
  status?: GuardianLinkStatus;
}

export const guardiansService = {
  list: (query: GuardianQuery, signal?: AbortSignal) =>
    api.get('/guardian-links', { query, signal }),
  verify: (linkId: string, body: GuardianVerification) =>
    api.post('/guardian-links/{linkId}/verification', { path: { linkId }, body }),
  revoke: (linkId: string, body: GuardianRevocation) =>
    api.post('/guardian-links/{linkId}/revocation', { path: { linkId }, body }),
  makePrimary: (linkId: string, body: VersionOnly) =>
    api.post('/guardian-links/{linkId}/primary', { path: { linkId }, body }),
};

export interface PromotionQuery extends Paging {
  status?: PromotionStatus;
}

export const promotionsService = {
  list: (query: PromotionQuery, signal?: AbortSignal) => api.get('/promotions', { query, signal }),
  get: (promotionId: string, signal?: AbortSignal) =>
    api.get('/promotions/{promotionId}', { path: { promotionId }, signal }),
  candidates: (query: { sectionId: string; toYearId: string }, signal?: AbortSignal) =>
    api.get('/promotions/candidates', { query, signal }),
  create: (body: PromotionInput) => api.post('/promotions', { body }),
  update: (promotionId: string, body: PromotionUpdate) =>
    api.put('/promotions/{promotionId}', { path: { promotionId }, body }),
  confirm: (promotionId: string, body: VersionOnly) =>
    api.post('/promotions/{promotionId}/confirmation', { path: { promotionId }, body }),
  cancel: (promotionId: string, body: VersionedReason) =>
    api.post('/promotions/{promotionId}/cancellation', { path: { promotionId }, body }),
};

/** What someone may read about themselves or a linked child. No staff permission is involved. */
export const ownRecordService = {
  student: (signal?: AbortSignal) => api.get('/me/student', { signal }),
  children: (signal?: AbortSignal) => api.get('/me/children', { signal }),
  child: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/children/{studentId}', { ...one(studentId), signal }),
};
