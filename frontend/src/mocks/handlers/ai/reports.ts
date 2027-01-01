import { http, HttpResponse } from 'msw';
import type {
  AiCommand,
  AiPublishedReport,
  AiReportDraft,
  AiReportDraftInput,
  AiRestoreInput,
  AiWithdrawal,
  Session,
} from '@/api/types';
import { clock } from '../../clock';
import { readersOf, reportFacts } from '../../data/ai/reports';
import type { AiReportDraftRow } from '../../data/ai/types';
import { actorName } from '../../data/names';
import { rosterOn } from '../../data/registers';
import { sectionRef } from '../../data/schedule';
import { studentName } from '../../data/students';
import type { Dataset } from '../../data/types';
import { fieldsProblem, missing, open, reasonOf, url } from '../../http';
import { aiShapes as shapes } from '../../rules/ai-shapes';
import { sameContent } from '../../sent-requests';
import { forbidden, holdsRole, linksInForce } from '../own-records';
import {
  aiAudit,
  aiChange,
  byTool,
  closedBecause,
  isOpen,
  needsReview,
  beginAi,
  restore,
  saveContent,
  settled,
} from './engine';

/** Whether the records say something else now than when the report was written. */
function isOutdated(data: Dataset, session: Session, row: AiReportDraftRow) {
  if (row.tool !== 'guardian_report' || row.studentId === null || row.sectionId === null) {
    return false;
  }
  const { figures } = reportFacts(data, session, {
    studentId: row.studentId,
    sectionId: row.sectionId,
    from: row.from,
    to: row.to,
  });
  return !sameContent(figures, row.figures);
}

/** One report for one child and one period. A second one has to replace the first openly. */
const alreadyPublished = (data: Dataset, row: AiReportDraftRow) =>
  data.aiDrafts.some(
    (other) =>
      other.id !== row.id &&
      other.tool === 'guardian_report' &&
      other.status === 'published' &&
      other.studentId === row.studentId &&
      other.from === row.from &&
      other.to === row.to,
  );

function textProblem({ content }: AiReportDraftRow) {
  const filled = content.filter(({ text }) => text.en.trim() || text.bn.trim());
  if (filled.length === 0) return 'empty_report';
  return filled.some(({ text }) => !text.en.trim() || !text.bn.trim()) ? 'one_language' : null;
}

export function reportDraftView(
  data: Dataset,
  session: Session,
  row: AiReportDraftRow,
): AiReportDraft {
  const student = data.students.find((item) => item.id === row.studentId);
  const roll = rosterOn(data, row.sectionId ?? '', row.to).find(
    (item) => item.studentId === row.studentId,
  )?.roll;
  const outdated = row.status !== 'published' && isOutdated(data, session, row);
  const guardians = row.studentId === null ? 0 : readersOf(data, row.studentId);
  const guardian = row.tool === 'guardian_report';
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reviewedAt: row.reviewedAt,
    versions: row.versions.map(({ number, at, reason }) => ({ number, at, reason })).reverse(),
    runningJobId: row.runningJobId,
    kind: guardian ? 'guardian' : 'management',
    title: row.title,
    from: row.from,
    to: row.to,
    student:
      student && row.sectionId !== null
        ? {
            id: student.id,
            name: studentName(data, student),
            roll: roll ?? 0,
            section: sectionRef(data, row.sectionId).name,
          }
        : null,
    sections: row.content,
    figures: row.figures,
    sources: row.sources,
    outdated,
    guardians,
    publication: row.publication && { ...row.publication, simulated: true },
    may: {
      edit: isOpen(row),
      review: isOpen(row) && row.status === 'draft' && textProblem(row) === null,
      publish:
        guardian &&
        isOpen(row) &&
        row.status === 'reviewed' &&
        !outdated &&
        guardians > 0 &&
        !alreadyPublished(data, row),
      withdraw: row.status === 'published',
      discard: isOpen(row),
    },
  };
}

const find = byTool<AiReportDraftRow>('guardian_report', 'management_report');
const draftWork = {
  permissions: ['ai.reports', 'ai.assistant'] as const,
  find,
  versionOf: (row: AiReportDraftRow) => row.version,
  view: ({ data, session, row }: { data: Dataset; session: Session; row: AiReportDraftRow }) =>
    reportDraftView(data, session, row),
};
const path = '/ai/report-drafts/:draftId';

/** Publishing is for reports about a student. A report for the leadership stays with its author. */
const ofStudent = (data: Dataset, session: Session, params: Record<string, string>) => {
  const row = find(data, session, params);
  return row?.tool === 'guardian_report' ? row : undefined;
};

export const aiReportHandlers = [
  http.get(url(path), async (info) => {
    const context = await beginAi(info, draftWork.permissions);
    if (context instanceof Response) return context;
    const data = settled(context);
    const row = find(data, context.session, info.params as Record<string, string>);
    return row ? HttpResponse.json(reportDraftView(data, context.session, row)) : missing();
  }),

  aiChange<AiReportDraftInput, AiReportDraftRow>({
    ...draftWork,
    method: 'put',
    path,
    shape: shapes.report,
    refusal: ({ row }) => closedBecause(row),
    run: ({ data, session, row, body }) => {
      const keys = body.sections.map(({ key }) => key);
      if (new Set(keys).size < keys.length) return fieldsProblem({ sections: 'twice' });
      const content = body.sections.map(({ key, text }) => ({
        key,
        text: { en: text.en.trim(), bn: text.bn.trim() },
      }));
      if (sameContent(content, row.content)) return;
      saveContent(row, content, 'edited');
      aiAudit(data, session, 'updated', 'ai_draft', row);
    },
  }),

  aiChange<AiCommand, AiReportDraftRow>({
    ...draftWork,
    path: `${path}/review`,
    shape: shapes.command,
    refusal: ({ row }) => {
      const no = closedBecause(row);
      if (no) return no;
      if (row.status === 'reviewed') return { fields: { draft: 'is_reviewed' } };
      const problem = textProblem(row);
      return problem ? { fields: { draft: problem } } : null;
    },
    run: ({ data, session, row }) => {
      row.status = 'reviewed';
      row.version += 1;
      row.reviewedAt = clock.now;
      row.updatedAt = clock.now;
      aiAudit(data, session, 'verified', 'ai_draft', row);
    },
  }),

  aiChange<AiRestoreInput, AiReportDraftRow>({
    ...draftWork,
    path: `${path}/restoration`,
    shape: shapes.restore,
    refusal: ({ row }) => closedBecause(row),
    run: (work) => restore(work, work.body.number),
  }),

  /* Linked guardians can read it from now on. No message leaves the school, here or later. */
  aiChange<AiCommand, AiReportDraftRow>({
    ...draftWork,
    permissions: ['ai.reports'],
    find: ofStudent,
    path: `${path}/publication`,
    shape: shapes.command,
    refusal: ({ data, session, row }) => {
      const no = needsReview(row);
      if (no) return no;
      if (isOutdated(data, session, row)) return { fields: { draft: 'records_changed' } };
      if (readersOf(data, row.studentId!) === 0) return { fields: { draft: 'no_guardian' } };
      return alreadyPublished(data, row) ? { fields: { draft: 'already_published' } } : null;
    },
    run: ({ data, session, row }) => {
      row.status = 'published';
      row.version += 1;
      row.updatedAt = clock.now;
      row.publication = { publishedAt: clock.now, recipients: readersOf(data, row.studentId!) };
      aiAudit(data, session, 'published', 'ai_report', row);
    },
  }),

  aiChange<AiWithdrawal, AiReportDraftRow>({
    ...draftWork,
    permissions: ['ai.reports'],
    find: ofStudent,
    path: `${path}/withdrawal`,
    shape: shapes.withdrawal,
    refusal: ({ row }) =>
      row.status === 'published' ? null : { fields: { draft: 'not_published' } },
    run: ({ data, session, row, body }) => {
      row.status = 'draft';
      row.version += 1;
      row.updatedAt = clock.now;
      row.reviewedAt = null;
      row.publication = null;
      aiAudit(data, session, 'revoked', 'ai_report', row, reasonOf(body.reason));
    },
  }),

  /* What a family reads: published reports about the one child, without how they came about. */
  http.get(url('/me/children/:studentId/ai-reports'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'guardian')) return forbidden();
    const data = context.read();
    const { studentId } = info.params;
    if (!linksInForce(data, context).some((row) => row.studentId === studentId)) return missing();
    const reports = data.aiDrafts.flatMap((row): AiPublishedReport[] =>
      row.tool === 'guardian_report' &&
      row.status === 'published' &&
      row.studentId === studentId &&
      row.publication
        ? [
            {
              id: row.id,
              title: row.title,
              from: row.from,
              to: row.to,
              publishedAt: row.publication.publishedAt,
              by: actorName(data, row.ownerId),
              sections: row.content,
              figures: row.figures,
            },
          ]
        : [],
    );
    return HttpResponse.json(context.empty ? [] : reports.sort((a, b) => b.to.localeCompare(a.to)));
  }),
];
