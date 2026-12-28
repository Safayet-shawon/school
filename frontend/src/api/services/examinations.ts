import { api } from '../client';
import type {
  AdmitCardIssue,
  AdmitCardReissue,
  DutyInput,
  DutyPublication,
  DutyReplacement,
  ExamCommand,
  ExamDecision,
  ExamInput,
  ExamNoteCommand,
  ExamReasonCommand,
  ExamScheduleInput,
  ExamStage,
  ExamTypeInput,
  ExamUpdate,
  MarkAdjustmentInput,
  MarksDraftInput,
  PaperAccessInput,
  PaperInput,
  PaperStatus,
  QuestionInput,
  QuestionKind,
  QuestionStatus,
  QuestionStatusInput,
  RegisterAssignment,
  RegisterState,
  ResultCorrectionInput,
  ResultExportInput,
  SeatingInput,
  SeatingRequest,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

export interface ExamQuery extends Paging {
  search?: string;
  stage?: ExamStage;
  typeId?: string;
  yearId?: string;
  classId?: string;
}

export interface ExamScheduleQuery {
  from: string;
  to: string;
  examId?: string;
  classId?: string;
  shiftId?: string;
}

export interface RegisterListQuery extends Paging {
  view?: 'verification' | 'approval' | 'missing';
  search?: string;
  state?: RegisterState;
  examId?: string;
  classId?: string;
  sectionId?: string;
  subjectId?: string;
}

export interface ResultQuery {
  version?: number;
  sectionId?: string;
}

export interface ResultCorrectionQuery extends Paging {
  status?: 'requested' | 'approved' | 'rejected';
  examId?: string;
}

export interface AdmitCardQuery extends Paging {
  state?: 'waiting' | 'issued' | 'review' | 'restricted' | 'outdated';
  search?: string;
  sectionId?: string;
}

export interface QuestionQuery extends Paging {
  search?: string;
  subjectId?: string;
  classId?: string;
  kind?: QuestionKind;
  difficulty?: 'easy' | 'medium' | 'hard';
  status?: QuestionStatus;
}

export interface PaperQuery extends Paging {
  status?: PaperStatus;
  examId?: string;
}

const exam = (examId: string) => ({ path: { examId } });
const register = (registerId: string) => ({ path: { registerId } });
const seat = (examId: string, sessionId: string) => ({ path: { examId, sessionId } });
const paper = (paperId: string) => ({ path: { paperId } });

export const examinationService = {
  overview: (signal?: AbortSignal) => api.get('/examinations/overview', { signal }),
  options: (signal?: AbortSignal) => api.get('/examinations/options', { signal }),
  types: (signal?: AbortSignal) => api.get('/examinations/types', { signal }),
  addType: (body: ExamTypeInput) => api.post('/examinations/types', { body }),
  changeType: (typeId: string, body: ExamTypeInput) =>
    api.put('/examinations/types/{typeId}', { path: { typeId }, body }),
  exams: (query: ExamQuery, signal?: AbortSignal) =>
    api.get('/examinations/exams', { query, signal }),
  exam: (id: string, signal?: AbortSignal) =>
    api.get('/examinations/exams/{examId}', { ...exam(id), signal }),
  create: (body: ExamInput) => api.post('/examinations/exams', { body }),
  change: (id: string, body: ExamUpdate) =>
    api.put('/examinations/exams/{examId}', { ...exam(id), body }),
  cancel: (id: string, body: ExamReasonCommand) =>
    api.post('/examinations/exams/{examId}/cancellation', { ...exam(id), body }),
  saveSchedule: (id: string, body: ExamScheduleInput) =>
    api.put('/examinations/exams/{examId}/schedule', { ...exam(id), body }),
  checkSchedule: (id: string, body: ExamScheduleInput) =>
    api.post('/examinations/exams/{examId}/schedule/check', { ...exam(id), body }),
  publishSchedule: (id: string, body: ExamNoteCommand) =>
    api.post('/examinations/exams/{examId}/schedule/publication', { ...exam(id), body }),
  schedule: (query: ExamScheduleQuery, signal?: AbortSignal) =>
    api.get('/examinations/schedule', { query, signal }),

  registers: (query: RegisterListQuery, signal?: AbortSignal) =>
    api.get('/examinations/marks', { query, signal }),
  register: (id: string, signal?: AbortSignal) =>
    api.get('/examinations/marks/{registerId}', { ...register(id), signal }),
  saveMarks: (id: string, body: MarksDraftInput) =>
    api.put('/examinations/marks/{registerId}/draft', { ...register(id), body }),
  submitMarks: (id: string, body: ExamCommand) =>
    api.post('/examinations/marks/{registerId}/submission', { ...register(id), body }),
  verifyMarks: (id: string, body: ExamNoteCommand) =>
    api.post('/examinations/marks/{registerId}/verification', { ...register(id), body }),
  returnMarks: (id: string, body: ExamReasonCommand) =>
    api.post('/examinations/marks/{registerId}/return', { ...register(id), body }),
  approveMarks: (id: string, body: ExamNoteCommand) =>
    api.post('/examinations/marks/{registerId}/approval', { ...register(id), body }),
  assignTeacher: (id: string, body: RegisterAssignment) =>
    api.post('/examinations/marks/{registerId}/assignment', { ...register(id), body }),
  proposeMark: (id: string, body: MarkAdjustmentInput) =>
    api.post('/examinations/marks/{registerId}/adjustments', { ...register(id), body }),
  decideMark: (registerId: string, adjustmentId: string, body: ExamDecision) =>
    api.post('/examinations/marks/{registerId}/adjustments/{adjustmentId}/decision', {
      path: { registerId, adjustmentId },
      body,
    }),

  results: (id: string, query: ResultQuery, signal?: AbortSignal) =>
    api.get('/examinations/exams/{examId}/results', { ...exam(id), query, signal }),
  publishResults: (id: string, body: ExamNoteCommand) =>
    api.post('/examinations/exams/{examId}/results/publication', { ...exam(id), body }),
  exportResults: (id: string, body: ResultExportInput) =>
    api.post('/examinations/exams/{examId}/results/export', { ...exam(id), body }),
  requestCorrection: (id: string, body: ResultCorrectionInput) =>
    api.post('/examinations/exams/{examId}/results/corrections', { ...exam(id), body }),
  corrections: (query: ResultCorrectionQuery, signal?: AbortSignal) =>
    api.get('/examinations/corrections', { query, signal }),
  decideCorrection: (correctionId: string, body: ExamDecision) =>
    api.post('/examinations/corrections/{correctionId}/decision', {
      path: { correctionId },
      body,
    }),

  seating: (examId: string, sessionId: string, signal?: AbortSignal) =>
    api.get('/examinations/exams/{examId}/sessions/{sessionId}/seating', {
      ...seat(examId, sessionId),
      signal,
    }),
  saveSeating: (examId: string, sessionId: string, body: SeatingInput) =>
    api.put('/examinations/exams/{examId}/sessions/{sessionId}/seating', {
      ...seat(examId, sessionId),
      body,
    }),
  suggestSeating: (examId: string, sessionId: string, body: SeatingRequest) =>
    api.post('/examinations/exams/{examId}/sessions/{sessionId}/seating/suggestion', {
      ...seat(examId, sessionId),
      body,
    }),
  publishSeating: (examId: string, sessionId: string, body: ExamNoteCommand) =>
    api.post('/examinations/exams/{examId}/sessions/{sessionId}/seating/publication', {
      ...seat(examId, sessionId),
      body,
    }),

  duties: (id: string, signal?: AbortSignal) =>
    api.get('/examinations/exams/{examId}/duties', { ...exam(id), signal }),
  dutyStaff: (id: string, sessionId: string, signal?: AbortSignal) =>
    api.get('/examinations/exams/{examId}/duties/staff', {
      ...exam(id),
      query: { sessionId },
      signal,
    }),
  assignDuty: (id: string, body: DutyInput) =>
    api.post('/examinations/exams/{examId}/duties', { ...exam(id), body }),
  publishDuties: (id: string, body: DutyPublication) =>
    api.post('/examinations/exams/{examId}/duties/publication', { ...exam(id), body }),
  replaceDuty: (examId: string, dutyId: string, body: DutyReplacement) =>
    api.post('/examinations/exams/{examId}/duties/{dutyId}/replacement', {
      path: { examId, dutyId },
      body,
    }),
  cancelDuty: (examId: string, dutyId: string, body: ExamReasonCommand) =>
    api.post('/examinations/exams/{examId}/duties/{dutyId}/cancellation', {
      path: { examId, dutyId },
      body,
    }),

  admitCards: (id: string, query: AdmitCardQuery, signal?: AbortSignal) =>
    api.get('/examinations/exams/{examId}/admit-cards', { ...exam(id), query, signal }),
  issueCards: (id: string, body: AdmitCardIssue) =>
    api.post('/examinations/exams/{examId}/admit-cards', { ...exam(id), body }),
  reissueCard: (examId: string, studentId: string, body: AdmitCardReissue) =>
    api.post('/examinations/exams/{examId}/admit-cards/{studentId}/reissue', {
      path: { examId, studentId },
      body,
    }),

  questions: (query: QuestionQuery, signal?: AbortSignal) =>
    api.get('/examinations/questions', { query, signal }),
  addQuestion: (body: QuestionInput) => api.post('/examinations/questions', { body }),
  changeQuestion: (questionId: string, body: QuestionInput) =>
    api.put('/examinations/questions/{questionId}', { path: { questionId }, body }),
  setQuestionStatus: (questionId: string, body: QuestionStatusInput) =>
    api.post('/examinations/questions/{questionId}/status', { path: { questionId }, body }),

  papers: (query: PaperQuery, signal?: AbortSignal) =>
    api.get('/examinations/question-papers', { query, signal }),
  paper: (id: string, signal?: AbortSignal) =>
    api.get('/examinations/question-papers/{paperId}', { ...paper(id), signal }),
  addPaper: (body: PaperInput) => api.post('/examinations/question-papers', { body }),
  changePaper: (id: string, body: PaperInput) =>
    api.put('/examinations/question-papers/{paperId}', { ...paper(id), body }),
  submitPaper: (id: string, body: ExamCommand) =>
    api.post('/examinations/question-papers/{paperId}/submission', { ...paper(id), body }),
  reviewPaper: (id: string, body: ExamDecision) =>
    api.post('/examinations/question-papers/{paperId}/review', { ...paper(id), body }),
  lockPaper: (id: string, body: ExamCommand) =>
    api.post('/examinations/question-papers/{paperId}/lock', { ...paper(id), body }),
  revisePaper: (id: string, body: ExamReasonCommand) =>
    api.post('/examinations/question-papers/{paperId}/revision', { ...paper(id), body }),
  /** Every opening of the words of a paper is written down, so this is never prepared ahead. */
  openPaper: (id: string, body: PaperAccessInput) =>
    api.post('/examinations/question-papers/{paperId}/access', { ...paper(id), body }),

  own: (signal?: AbortSignal) => api.get('/me/examinations', { signal }),
};

/** What a student or a guardian reads. Published results only, and nothing to change. */
export const ownResultsService = {
  student: (signal?: AbortSignal) => api.get('/me/results', { signal }),
  child: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/children/{studentId}/results', { path: { studentId }, signal }),
};
