import { api } from '../client';
import type {
  AttendanceCorrectionDecision,
  AttendanceCorrectionInput,
  AttendanceCorrectionStatus,
  AttendanceDraft,
  AttendanceState,
  AttendanceSubmission,
  ClassroomRecordInput,
  HomeworkFollowUpInput,
} from '../types';
import type { DayRange } from './planning';

interface Paging {
  page: number;
  pageSize: number;
}

export interface RegisterQuery extends DayRange, Paging {
  sectionId?: string;
  subjectId?: string;
  state?: AttendanceState;
  /** Only registers that are missing. */
  pending?: boolean;
  /** Only lessons the caller stands in. */
  mine?: boolean;
  /** Also lessons whose register nobody asks for. */
  optional?: boolean;
}

export interface CorrectionQuery extends Paging {
  status?: AttendanceCorrectionStatus;
  sectionId?: string;
  own?: boolean;
}

export interface AttendanceQuery extends DayRange {
  sectionId: string;
  /** One subject's lessons. Without it, the attendance of the school day. */
  subjectId?: string;
}

const one = (sessionId: string) => ({ path: { sessionId } });

export const attendanceService = {
  registers: (query: RegisterQuery, signal?: AbortSignal) =>
    api.get('/attendance/sessions', { query, signal }),
  register: (sessionId: string, signal?: AbortSignal) =>
    api.get('/attendance/sessions/{sessionId}', { ...one(sessionId), signal }),
  saveDraft: (sessionId: string, body: AttendanceDraft) =>
    api.put('/attendance/sessions/{sessionId}', { ...one(sessionId), body }),
  submit: (sessionId: string, body: AttendanceSubmission) =>
    api.post('/attendance/sessions/{sessionId}/submission', { ...one(sessionId), body }),
  requestCorrection: (sessionId: string, body: AttendanceCorrectionInput) =>
    api.post('/attendance/sessions/{sessionId}/corrections', { ...one(sessionId), body }),
  corrections: (query: CorrectionQuery, signal?: AbortSignal) =>
    api.get('/attendance/corrections', { query, signal }),
  decide: (correctionId: string, body: AttendanceCorrectionDecision) =>
    api.post('/attendance/corrections/{correctionId}/decision', { path: { correctionId }, body }),
  daily: (date: string, signal?: AbortSignal) =>
    api.get('/attendance/daily', { query: { date }, signal }),
  summary: (query: AttendanceQuery, signal?: AbortSignal) =>
    api.get('/attendance/summary', { query, signal }),
  student: (studentId: string, query: AttendanceQuery, signal?: AbortSignal) =>
    api.get('/attendance/students/{studentId}', { path: { studentId }, query, signal }),
};

export const teachingService = {
  day: (signal?: AbortSignal) => api.get('/me/teaching-day', { signal }),
  classes: (signal?: AbortSignal) => api.get('/me/classes', { signal }),
  class: (sectionId: string, signal?: AbortSignal) =>
    api.get('/me/classes/{sectionId}', { path: { sectionId }, signal }),
  classroom: (lessonId: string, signal?: AbortSignal) =>
    api.get('/classroom/{lessonId}', { path: { lessonId }, signal }),
  saveRecord: (lessonId: string, body: ClassroomRecordInput) =>
    api.put('/classroom/{lessonId}/record', { path: { lessonId }, body }),
  followUp: (homeworkId: string, signal?: AbortSignal) =>
    api.get('/homework/{homeworkId}/follow-up', { path: { homeworkId }, signal }),
  saveFollowUp: (homeworkId: string, body: HomeworkFollowUpInput) =>
    api.put('/homework/{homeworkId}/follow-up', { path: { homeworkId }, body }),
};
