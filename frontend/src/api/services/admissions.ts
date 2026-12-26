import { api } from '../client';
import type {
  AdmissionCycleInput,
  AdmissionCycleUpdate,
  ApplicationAnswer,
  ApplicationCorrection,
  ApplicationDecision,
  ApplicationLookup,
  ApplicationReview,
  ApplicationSort,
  ApplicationStatus,
  ApplicationSubmission,
  AssessmentInput,
  AssessmentResult,
  DocumentCheck,
  EnrollmentInput,
  EnrollmentRulesUpdate,
  StatusChange,
} from '../types';

export interface ApplicationQuery {
  page: number;
  pageSize: number;
  q?: string;
  status?: ApplicationStatus;
  cycleId?: string;
  yearId?: string;
  classId?: string;
  shiftId?: string;
  campusId?: string;
  from?: string;
  to?: string;
  sort?: ApplicationSort;
}

const one = (applicationId: string) => ({ path: { applicationId } });

/** For the school. Everything here needs a session and is limited to the person's part. */
export const admissionsService = {
  overview: (yearId: string | undefined, signal?: AbortSignal) =>
    api.get('/admissions/overview', { query: { yearId }, signal }),
  cycles: (signal?: AbortSignal) =>
    api.get('/admissions/cycles', { query: { page: 1, pageSize: 50 }, signal }),
  cycle: (cycleId: string, signal?: AbortSignal) =>
    api.get('/admissions/cycles/{cycleId}', { path: { cycleId }, signal }),
  createCycle: (body: AdmissionCycleInput) => api.post('/admissions/cycles', { body }),
  updateCycle: (cycleId: string, body: AdmissionCycleUpdate) =>
    api.put('/admissions/cycles/{cycleId}', { path: { cycleId }, body }),
  setCycleStatus: (cycleId: string, body: StatusChange) =>
    api.post('/admissions/cycles/{cycleId}/status', { path: { cycleId }, body }),

  applications: (query: ApplicationQuery, signal?: AbortSignal) =>
    api.get('/admissions/applications', { query, signal }),
  application: (applicationId: string, signal?: AbortSignal) =>
    api.get('/admissions/applications/{applicationId}', { ...one(applicationId), signal }),
  correct: (applicationId: string, body: ApplicationCorrection) =>
    api.put('/admissions/applications/{applicationId}', { ...one(applicationId), body }),
  review: (applicationId: string, body: ApplicationReview) =>
    api.post('/admissions/applications/{applicationId}/review', { ...one(applicationId), body }),
  checkDocument: (applicationId: string, documentId: string, body: DocumentCheck) =>
    api.post('/admissions/applications/{applicationId}/documents/{documentId}', {
      path: { applicationId, documentId },
      body,
    }),
  schedule: (applicationId: string, body: AssessmentInput) =>
    api.post('/admissions/applications/{applicationId}/assessments', {
      ...one(applicationId),
      body,
    }),
  recordAssessment: (applicationId: string, assessmentId: string, body: AssessmentResult) =>
    api.post('/admissions/applications/{applicationId}/assessments/{assessmentId}', {
      path: { applicationId, assessmentId },
      body,
    }),
  decide: (applicationId: string, body: ApplicationDecision) =>
    api.post('/admissions/applications/{applicationId}/decision', { ...one(applicationId), body }),

  enrollmentOptions: (applicationId: string, signal?: AbortSignal) =>
    api.get('/admissions/applications/{applicationId}/enrollment', {
      ...one(applicationId),
      signal,
    }),
  enroll: (applicationId: string, body: EnrollmentInput) =>
    api.post('/admissions/applications/{applicationId}/enrollment', {
      ...one(applicationId),
      body,
    }),
  rules: (signal?: AbortSignal) => api.get('/enrollment-rules', { signal }),
  saveRules: (body: EnrollmentRulesUpdate) => api.put('/enrollment-rules', { body }),
};

/**
 * For families, without an account. A reference and a birthday are only ever sent
 * in a body, so neither of them ends up in an address, a history or a log.
 */
export const publicAdmissionsService = {
  open: (signal?: AbortSignal) => api.get('/public/admissions', { signal }),
  apply: (body: ApplicationSubmission) => api.post('/public/admissions/applications', { body }),
  progress: (body: ApplicationLookup) => api.post('/public/admissions/progress', { body }),
  answer: (body: ApplicationAnswer) => api.post('/public/admissions/answers', { body }),
};
