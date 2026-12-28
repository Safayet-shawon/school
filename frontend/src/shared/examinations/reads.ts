import 'server-only';
import type { ServerRead } from '@/api/prefetched';
import { queryKeys } from '@/api/query-keys';
import { serverGet } from '@/api/server-client';
import type {
  AdmitCardQuery,
  ExamQuery,
  ExamScheduleQuery,
  PaperQuery,
  QuestionQuery,
  RegisterListQuery,
  ResultCorrectionQuery,
  ResultQuery,
} from '@/api/services/examinations';
import type { Session } from '@/api/types';
import { cacheContext } from '@/platform/access/context';

/**
 * What the server can prepare for the pages about examinations. The words of a question paper are
 * not among them: each opening is written down, and only a person can decide to open it.
 */
export function examinationReads(session: Session) {
  const context = queryKeys(cacheContext(session));
  const keys = context.admin.examinations;
  const read = (queryKey: readonly unknown[], queryFn: () => Promise<unknown>): ServerRead => ({
    queryKey,
    queryFn,
  });
  return {
    overview: read(keys.overview, () => serverGet('/examinations/overview')),
    options: read(keys.options, () => serverGet('/examinations/options')),
    types: read(keys.types, () => serverGet('/examinations/types')),
    exams: (query: ExamQuery) =>
      read(keys.exams(query), () => serverGet('/examinations/exams', { query })),
    exam: (examId: string) =>
      read(keys.exam(examId), () =>
        serverGet('/examinations/exams/{examId}', { path: { examId } }),
      ),
    schedule: (query: ExamScheduleQuery) =>
      read(keys.schedule(query), () => serverGet('/examinations/schedule', { query })),
    registers: (query: RegisterListQuery) =>
      read(keys.registers(query), () => serverGet('/examinations/marks', { query })),
    register: (registerId: string) =>
      read(keys.register(registerId), () =>
        serverGet('/examinations/marks/{registerId}', { path: { registerId } }),
      ),
    results: (examId: string, query: ResultQuery) =>
      read(keys.results(examId, query), () =>
        serverGet('/examinations/exams/{examId}/results', { path: { examId }, query }),
      ),
    corrections: (query: ResultCorrectionQuery) =>
      read(keys.corrections(query), () => serverGet('/examinations/corrections', { query })),
    duties: (examId: string) =>
      read(keys.duties(examId), () =>
        serverGet('/examinations/exams/{examId}/duties', { path: { examId } }),
      ),
    admitCards: (examId: string, query: AdmitCardQuery) =>
      read(keys.admitCards(examId, query), () =>
        serverGet('/examinations/exams/{examId}/admit-cards', { path: { examId }, query }),
      ),
    questions: (query: QuestionQuery) =>
      read(keys.questions(query), () => serverGet('/examinations/questions', { query })),
    papers: (query: PaperQuery) =>
      read(keys.papers(query), () => serverGet('/examinations/question-papers', { query })),
    paper: (paperId: string) =>
      read(keys.paper(paperId), () =>
        serverGet('/examinations/question-papers/{paperId}', { path: { paperId } }),
      ),
    own: read(keys.own, () => serverGet('/me/examinations')),
    ownResults: read(context.own.results, () => serverGet('/me/results')),
    childResults: (studentId: string) =>
      read(context.own.childResults(studentId), () =>
        serverGet('/me/children/{studentId}/results', { path: { studentId } }),
      ),
  };
}
