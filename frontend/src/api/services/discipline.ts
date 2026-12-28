import { api } from '../client';
import type {
  CaseReasonInput,
  CaseReviewInput,
  CaseState,
  ClearanceDecisionInput,
  ClearanceReasonInput,
  ClearanceState,
  ContactAcknowledgement,
  CorrectionDecisionInput,
  CorrectiveTaskCommand,
  CorrectiveTaskState,
  DisciplineExportInput,
  EscalationInput,
  GuardianContactInput,
  IncidentCorrectionInput,
  IncidentInput,
  InterventionInput,
  InterventionOutcomeInput,
  MeetingAnswerInput,
  MeetingOutcomeInput,
  MeetingRequestInput,
  MeetingScheduleInput,
  MeetingStatus,
  ResolutionInput,
  TaskChangeInput,
  TaskVerificationInput,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

/** Narrows down to one part of the school. */
interface PlaceQuery {
  yearId?: string;
  campusId?: string;
  shiftId?: string;
  classId?: string;
  sectionId?: string;
}

export interface CaseQuery extends Paging, PlaceQuery {
  view?: 'mine' | 'waiting' | 'follow_up' | 'resolved';
  search?: string;
  state?: CaseState;
  level?: number;
  from?: string;
  to?: string;
}

export interface CourseQuery {
  date: string;
  subjectId?: string;
}

export interface TaskQuery extends Paging {
  lessonId?: string;
  state?: CorrectiveTaskState;
}

export interface MeetingQuery extends Paging {
  status?: MeetingStatus;
}

export interface DisciplineReportQuery extends PlaceQuery {
  from: string;
  to: string;
  state?: CaseState;
  level?: number;
}

export interface ClearanceQuery extends Paging, PlaceQuery {
  state?: ClearanceState;
  search?: string;
}

const one = (caseId: string) => ({ path: { caseId } });

export const disciplineService = {
  overview: (signal?: AbortSignal) => api.get('/discipline/overview', { signal }),
  courses: (signal?: AbortSignal) => api.get('/discipline/courses', { signal }),
  course: (sectionId: string, query: CourseQuery, signal?: AbortSignal) =>
    api.get('/discipline/courses/{sectionId}', { path: { sectionId }, query, signal }),
  report: (body: IncidentInput) => api.post('/discipline/incidents', { body }),
  cases: (query: CaseQuery, signal?: AbortSignal) =>
    api.get('/discipline/cases', { query, signal }),
  case: (caseId: string, signal?: AbortSignal) =>
    api.get('/discipline/cases/{caseId}', { ...one(caseId), signal }),
  assignTask: (caseId: string, body: CorrectiveTaskCommand) =>
    api.post('/discipline/cases/{caseId}/tasks', { ...one(caseId), body }),
  changeTask: (caseId: string, taskId: string, body: TaskChangeInput) =>
    api.post('/discipline/cases/{caseId}/tasks/{taskId}/change', {
      path: { caseId, taskId },
      body,
    }),
  review: (caseId: string, body: CaseReviewInput) =>
    api.post('/discipline/cases/{caseId}/reviews', { ...one(caseId), body }),
  intervene: (caseId: string, body: InterventionInput) =>
    api.post('/discipline/cases/{caseId}/interventions', { ...one(caseId), body }),
  closeIntervention: (caseId: string, interventionId: string, body: InterventionOutcomeInput) =>
    api.post('/discipline/cases/{caseId}/interventions/{interventionId}/outcome', {
      path: { caseId, interventionId },
      body,
    }),
  escalate: (caseId: string, body: EscalationInput) =>
    api.post('/discipline/cases/{caseId}/escalations', { ...one(caseId), body }),
  contact: (caseId: string, body: GuardianContactInput) =>
    api.post('/discipline/cases/{caseId}/contacts', { ...one(caseId), body }),
  requestMeeting: (caseId: string, body: MeetingRequestInput) =>
    api.post('/discipline/cases/{caseId}/meetings', { ...one(caseId), body }),
  scheduleMeeting: (caseId: string, meetingId: string, body: MeetingScheduleInput) =>
    api.post('/discipline/cases/{caseId}/meetings/{meetingId}/schedule', {
      path: { caseId, meetingId },
      body,
    }),
  recordMeeting: (caseId: string, meetingId: string, body: MeetingOutcomeInput) =>
    api.post('/discipline/cases/{caseId}/meetings/{meetingId}/outcome', {
      path: { caseId, meetingId },
      body,
    }),
  cancelMeeting: (caseId: string, meetingId: string, body: CaseReasonInput) =>
    api.post('/discipline/cases/{caseId}/meetings/{meetingId}/cancellation', {
      path: { caseId, meetingId },
      body,
    }),
  resolve: (caseId: string, body: ResolutionInput) =>
    api.post('/discipline/cases/{caseId}/resolution', { ...one(caseId), body }),
  reopen: (caseId: string, body: CaseReasonInput) =>
    api.post('/discipline/cases/{caseId}/reopening', { ...one(caseId), body }),
  correct: (caseId: string, body: IncidentCorrectionInput) =>
    api.post('/discipline/cases/{caseId}/corrections', { ...one(caseId), body }),
  decideCorrection: (caseId: string, correctionId: string, body: CorrectionDecisionInput) =>
    api.post('/discipline/cases/{caseId}/corrections/{correctionId}/decision', {
      path: { caseId, correctionId },
      body,
    }),
  tasks: (query: TaskQuery, signal?: AbortSignal) =>
    api.get('/discipline/tasks', { query, signal }),
  verify: (taskId: string, body: TaskVerificationInput) =>
    api.post('/discipline/tasks/{taskId}/verification', { path: { taskId }, body }),
  meetings: (query: MeetingQuery, signal?: AbortSignal) =>
    api.get('/discipline/meetings', { query, signal }),
  figures: (query: DisciplineReportQuery, signal?: AbortSignal) =>
    api.get('/discipline/reports', { query, signal }),
  export: (body: DisciplineExportInput) => api.post('/discipline/exports', { body }),
  clearance: (query: ClearanceQuery, signal?: AbortSignal) =>
    api.get('/discipline/clearance', { query, signal }),
  startClearance: (studentId: string, body: ClearanceReasonInput) =>
    api.post('/discipline/clearance/{studentId}/review', { path: { studentId }, body }),
  decideClearance: (studentId: string, body: ClearanceDecisionInput) =>
    api.post('/discipline/clearance/{studentId}/decision', { path: { studentId }, body }),
  overrideClearance: (studentId: string, body: ClearanceReasonInput) =>
    api.post('/discipline/clearance/{studentId}/override', { path: { studentId }, body }),
  student: (studentId: string, signal?: AbortSignal) =>
    api.get('/students/{studentId}/discipline', { path: { studentId }, signal }),
};

/** What a guardian reads and answers, for children with a verified link and for nobody else. */
export const guardianMessagesService = {
  list: (signal?: AbortSignal) => api.get('/me/discipline', { signal }),
  acknowledge: (contactId: string, body: ContactAcknowledgement) =>
    api.post('/me/discipline/contacts/{contactId}/acknowledgement', { path: { contactId }, body }),
  answer: (meetingId: string, body: MeetingAnswerInput) =>
    api.post('/me/discipline/meetings/{meetingId}/answer', { path: { meetingId }, body }),
};
