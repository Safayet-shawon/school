import { api } from '../client';
import type {
  GuardianRequestAnswer,
  GuardianRequestInput,
  GuardianRequestKind,
  GuardianRequestStatus,
  ReportPeriod,
} from '../types';
import type { DayRange } from './planning';

export interface OwnAttendanceQuery extends DayRange {
  subjectId?: string;
}
export interface OwnReportQuery {
  period: ReportPeriod;
  on: string;
}
export interface GuardianRequestQuery {
  status?: GuardianRequestStatus;
  kind?: GuardianRequestKind;
  page?: number;
  pageSize?: number;
}

const one = (studentId: string) => ({ path: { studentId } });

/** What a student reads about themselves, as "self", and a guardian about a linked child. */
export const portalService = {
  schoolDay: (signal?: AbortSignal) => api.get('/me/school-day', { signal }),
  calendar: (query: DayRange, signal?: AbortSignal) => api.get('/me/calendar', { query, signal }),
  routine: (studentId: string, query: DayRange, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/routine', { ...one(studentId), query, signal }),
  homework: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/homework', { ...one(studentId), signal }),
  subjects: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/subjects', { ...one(studentId), signal }),
  attendance: (studentId: string, query: OwnAttendanceQuery, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/attendance', { ...one(studentId), query, signal }),
  exams: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/examinations', { ...one(studentId), signal }),
  admitCard: (studentId: string, examId: string, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/examinations/{examId}/admit-card', {
      path: { studentId, examId },
      signal,
    }),
  support: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/support', { ...one(studentId), signal }),
  report: (studentId: string, query: OwnReportQuery, signal?: AbortSignal) =>
    api.get('/me/students/{studentId}/report', { ...one(studentId), query, signal }),
};

/** Appointments and complaints: what a guardian sends, and what the office answers. */
export const guardianRequestsService = {
  own: (signal?: AbortSignal) => api.get('/me/requests', { signal }),
  send: (studentId: string, body: GuardianRequestInput) =>
    api.post('/me/children/{studentId}/requests', { ...one(studentId), body }),
  withdraw: (requestId: string, version: number) =>
    api.post('/me/requests/{requestId}/withdrawal', { path: { requestId }, body: { version } }),
  list: (query: GuardianRequestQuery, signal?: AbortSignal) =>
    api.get('/guardian-requests', { query, signal }),
  answer: (requestId: string, body: GuardianRequestAnswer) =>
    api.post('/guardian-requests/{requestId}/answer', { path: { requestId }, body }),
};
