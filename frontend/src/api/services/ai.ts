import { api } from '../client';
import type {
  AiAnswersInput,
  AiBankInput,
  AiCancellation,
  AiCommand,
  AiDraftStatus,
  AiExamPaperInput,
  AiItemCommand,
  AiJobRetry,
  AiJobStatus,
  AiLessonDraftInput,
  AiLessonJobInput,
  AiLessonPlanInput,
  AiPaperDraftInput,
  AiPaperJobInput,
  AiQuestion,
  AiReportDraftInput,
  AiReportJobInput,
  AiRestoreInput,
  AiSettings,
  AiTool,
  AiWithdrawal,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

export interface AiJobQuery extends Paging {
  tool?: AiTool;
  status?: AiJobStatus;
}

export interface AiDraftQuery extends Paging {
  tool?: AiTool;
  status?: AiDraftStatus;
}

export interface AiPeriodQuery {
  sectionId: string;
  from: string;
  to: string;
}

export interface AiInsightQuery extends AiPeriodQuery {
  subjectId?: string;
}

const draft = (draftId: string) => ({ path: { draftId } });
const job = (jobId: string) => ({ path: { jobId } });

/** The simulated AI workspace. Behind this address nothing calls a model or leaves the school. */
export const aiService = {
  overview: (signal?: AbortSignal) => api.get('/ai/overview', { signal }),
  options: (signal?: AbortSignal) => api.get('/ai/options', { signal }),
  usage: (signal?: AbortSignal) => api.get('/ai/usage', { signal }),
  settings: (signal?: AbortSignal) => api.get('/ai/settings', { signal }),
  saveSettings: (body: AiSettings) => api.put('/ai/settings', { body }),

  jobs: (query: AiJobQuery, signal?: AbortSignal) => api.get('/ai/jobs', { query, signal }),
  job: (id: string, signal?: AbortSignal) => api.get('/ai/jobs/{jobId}', { ...job(id), signal }),
  cancel: (id: string, body: AiCancellation) =>
    api.post('/ai/jobs/{jobId}/cancellation', { ...job(id), body }),
  retry: (id: string, body: AiJobRetry) => api.post('/ai/jobs/{jobId}/retry', { ...job(id), body }),
  startPaper: (body: AiPaperJobInput) => api.post('/ai/paper-jobs', { body }),
  startLesson: (body: AiLessonJobInput) => api.post('/ai/lesson-jobs', { body }),
  startReports: (body: AiReportJobInput) => api.post('/ai/report-jobs', { body }),

  drafts: (query: AiDraftQuery, signal?: AbortSignal) => api.get('/ai/drafts', { query, signal }),
  discard: (id: string, body: AiCommand) =>
    api.post('/ai/drafts/{draftId}/discard', { ...draft(id), body }),

  paper: (id: string, signal?: AbortSignal) =>
    api.get('/ai/paper-drafts/{draftId}', { ...draft(id), signal }),
  savePaper: (id: string, body: AiPaperDraftInput) =>
    api.put('/ai/paper-drafts/{draftId}', { ...draft(id), body }),
  /** Every opening of the answers is written down, so this is never prepared ahead or cached. */
  openAnswers: (id: string) => api.post('/ai/paper-drafts/{draftId}/answer-access', draft(id)),
  saveAnswers: (id: string, body: AiAnswersInput) =>
    api.put('/ai/paper-drafts/{draftId}/answers', { ...draft(id), body }),
  regenerateQuestion: (id: string, body: AiItemCommand) =>
    api.post('/ai/paper-drafts/{draftId}/regeneration', { ...draft(id), body }),
  reviewPaper: (id: string, body: AiCommand) =>
    api.post('/ai/paper-drafts/{draftId}/review', { ...draft(id), body }),
  restorePaper: (id: string, body: AiRestoreInput) =>
    api.post('/ai/paper-drafts/{draftId}/restoration', { ...draft(id), body }),
  saveQuestions: (id: string, body: AiBankInput) =>
    api.post('/ai/paper-drafts/{draftId}/questions', { ...draft(id), body }),
  createPaper: (id: string, body: AiExamPaperInput) =>
    api.post('/ai/paper-drafts/{draftId}/question-paper', { ...draft(id), body }),

  lesson: (id: string, signal?: AbortSignal) =>
    api.get('/ai/lesson-drafts/{draftId}', { ...draft(id), signal }),
  saveLesson: (id: string, body: AiLessonDraftInput) =>
    api.put('/ai/lesson-drafts/{draftId}', { ...draft(id), body }),
  regenerateLesson: (id: string, body: AiCommand) =>
    api.post('/ai/lesson-drafts/{draftId}/regeneration', { ...draft(id), body }),
  reviewLesson: (id: string, body: AiCommand) =>
    api.post('/ai/lesson-drafts/{draftId}/review', { ...draft(id), body }),
  restoreLesson: (id: string, body: AiRestoreInput) =>
    api.post('/ai/lesson-drafts/{draftId}/restoration', { ...draft(id), body }),
  createLessonPlan: (id: string, body: AiLessonPlanInput) =>
    api.post('/ai/lesson-drafts/{draftId}/lesson-plan', { ...draft(id), body }),

  report: (id: string, signal?: AbortSignal) =>
    api.get('/ai/report-drafts/{draftId}', { ...draft(id), signal }),
  saveReport: (id: string, body: AiReportDraftInput) =>
    api.put('/ai/report-drafts/{draftId}', { ...draft(id), body }),
  reviewReport: (id: string, body: AiCommand) =>
    api.post('/ai/report-drafts/{draftId}/review', { ...draft(id), body }),
  restoreReport: (id: string, body: AiRestoreInput) =>
    api.post('/ai/report-drafts/{draftId}/restoration', { ...draft(id), body }),
  publishReport: (id: string, body: AiCommand) =>
    api.post('/ai/report-drafts/{draftId}/publication', { ...draft(id), body }),
  withdrawReport: (id: string, body: AiWithdrawal) =>
    api.post('/ai/report-drafts/{draftId}/withdrawal', { ...draft(id), body }),

  insights: (query: AiInsightQuery, signal?: AbortSignal) =>
    api.get('/ai/insights', { query, signal }),
  support: (query: AiPeriodQuery, signal?: AbortSignal) =>
    api.get('/ai/support', { query, signal }),

  conversations: (query: Paging, signal?: AbortSignal) =>
    api.get('/ai/conversations', { query, signal }),
  conversation: (conversationId: string, signal?: AbortSignal) =>
    api.get('/ai/conversations/{conversationId}', { path: { conversationId }, signal }),
  startConversation: (body: AiQuestion) => api.post('/ai/conversations', { body }),
  ask: (conversationId: string, body: AiQuestion) =>
    api.post('/ai/conversations/{conversationId}/messages', { path: { conversationId }, body }),
  reportFrom: (conversationId: string, messageId: string, submissionKey: string) =>
    api.post('/ai/conversations/{conversationId}/messages/{messageId}/report', {
      path: { conversationId, messageId },
      body: { submissionKey },
    }),

  /** What a linked guardian reads about one child. */
  published: (studentId: string, signal?: AbortSignal) =>
    api.get('/me/children/{studentId}/ai-reports', { path: { studentId }, signal }),
};
