import { http, HttpResponse } from 'msw';
import type {
  ComponentMark,
  ExamDecision,
  ExamNoteCommand,
  LocalizedText,
  ResultCorrection,
  ResultCorrectionInput,
  ResultExport,
  ResultExportInput,
  StudentResult,
} from '@/api/types';
import { can, canEverywhere } from '@/platform/access/permissions';
import { markProblem } from '@/platform/examinations/calculate';
import { clock } from '../clock';
import { audit } from '../data/audit';
import {
  calculate,
  correctionView,
  decisionRefusal,
  needsAnother,
  ownResults,
  publicationRefusal,
  publishedMark,
  reachesResults,
  recalculated,
  requestRefusal,
  resultsView,
  sameMark,
  seesCorrection,
  seesResults,
  snapshot,
} from '../data/exam-results';
import type { ExamRow, ResultCorrectionRow } from '../data/exam-types';
import { addExamEvent, examBy, tellAbout } from '../data/examinations';
import { plain } from '../data/names';
import { guardiansOf } from '../data/registers';
import { sectionBy, subjectRef } from '../data/schedule';
import { memberOf, studentOfMember } from '../data/students';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, nextId, open, paginate, queryOf, stale, url } from '../http';
import { examShapes as shapes } from '../rules/exam-shapes';
import { bodyAs } from '../rules/shape';
import { command, conflict, creation, refused } from './exam-commands';
import { forbidden, holdsRole, linksInForce } from './own-records';

const scoped = { everywhere: false };

/** Whole number of a published version. Anything else is refused and never read as the newest. */
function versionIn(row: ExamRow, wanted: string | number | null) {
  if (wanted === null || wanted === '') return row.results.at(-1) ?? null;
  return row.results.find((item) => String(item.version) === String(wanted));
}

/** Tells the student and whoever holds a verified link. The result itself is not in the text. */
function tellFamily(data: Dataset, studentId: string, title: LocalizedText) {
  const student = data.students.find((item) => item.id === studentId);
  if (!student) return;
  tellAbout(data, title, { userId: memberOf(data, student).userId }, 'record');
  for (const guardianId of guardiansOf(data, studentId)) {
    tellAbout(data, title, { childId: studentId, guardianId }, 'children');
  }
}

const resultRow = (item: StudentResult, subjectIds: string[]) => [
  String(item.student.roll),
  item.student.name.en,
  item.student.name.bn,
  item.section.name.en,
  ...subjectIds.flatMap((id) => {
    const own = item.subjects.find((one) => one.subject.id === id);
    return own ? [String(own.total ?? ''), own.grade ?? own.status] : ['', ''];
  }),
  String(item.total ?? ''),
  String(item.maxTotal),
  item.gpa === null ? '' : String(item.gpa),
  item.grade ?? '',
  item.status,
];

export const examResultHandlers = [
  http.get(url('/examinations/exams/:examId/results'), async (info) => {
    const context = await open(info, 'results.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const row = examBy(data, String(info.params.examId));
    if (!row || !seesResults(data, session, row)) return missing();
    const params = queryOf(info.request);
    const sectionId = params.get('sectionId') || null;
    if (sectionId && !row.config.sectionIds.includes(sectionId)) return missing();
    // Marks in progress are for the examination office only, never for one part of the school.
    const version = versionIn(row, params.get('version'));
    if (version === undefined) return missing();
    return HttpResponse.json(resultsView(data, session, row, version, sectionId));
  }),

  command<ExamNoteCommand, ExamRow>({
    path: '/examinations/exams/:examId/results/publication',
    permission: 'results.publish',
    shape: shapes.note,
    find: (data, session, { examId }) => {
      const row = examBy(data, examId!);
      return row && seesResults(data, session, row) ? row : undefined;
    },
    refusal: ({ data, session, row }) => publicationRefusal(data, session, row),
    versionOf: (row) => row.version,
    run: ({ data, session, row, body }) => {
      const students = calculate(data, row);
      row.results.push(
        snapshot(data, row, students, {
          publishedAt: clock.now,
          byId: session.user.id,
          reason: body.note.trim(),
          correctionId: null,
        }),
      );
      row.version += 1;
      addExamEvent(data, session, row.events, 'results_published', body.note.trim());
      audit(data, session, {
        action: 'published',
        resource: 'exam_result',
        resourceId: row.id,
        resourceName: row.config.name,
        changes: [{ field: 'version', before: null, after: plain('1') }],
        reason: body.note,
      });
      const { name } = row.config;
      for (const { student } of students) {
        tellFamily(data, student.id, {
          en: `Results are published: ${name.en}`,
          bn: `ফলাফল প্রকাশ হয়েছে: ${name.bn}`,
        });
      }
    },
    view: ({ data, session, row }) =>
      resultsView(data, session, row, row.results.at(-1) ?? null, null),
  }),

  http.post(url('/examinations/exams/:examId/results/export'), async (info) => {
    const context = await open(info, 'results.export');
    if (context instanceof Response) return context;
    const body = await bodyAs<ResultExportInput>(info.request, shapes.resultExport);
    if (body instanceof Response) return body;
    const { session } = context;
    return context.change((data) => {
      const row = examBy(data, String(info.params.examId));
      if (!row || !seesResults(data, session, row)) return missing();
      const version = versionIn(row, body.version);
      if (version === undefined) return missing();
      // Only what was published leaves the system.
      if (!version) return conflict('results', 'not_published');
      if (body.sectionId && !row.config.sectionIds.includes(body.sectionId)) return missing();
      const students = version.students.filter(
        ({ section }) =>
          (!body.sectionId || section.id === body.sectionId) &&
          reachesResults(data, session, section.id),
      );
      const subjectIds = [
        ...new Set(students.flatMap((item) => item.subjects.map((one) => one.subject.id))),
      ];
      const result: ResultExport = {
        name: `${row.reference}-v${version.version}.csv`,
        headers: [
          'roll',
          'name_en',
          'name_bn',
          'section',
          ...subjectIds.flatMap((id) => {
            const { en } = subjectRef(data, id).name;
            return [`${en} total`, `${en} grade`];
          }),
          'total',
          'max_total',
          'gpa',
          'grade',
          'status',
        ],
        rows: students.map((item) => resultRow(item, subjectIds)),
      };
      audit(data, session, {
        action: 'created',
        resource: 'exam_result',
        resourceId: row.id,
        resourceName: row.config.name,
        changes: [{ field: 'exported', before: null, after: plain(String(result.rows.length)) }],
        personal: true,
      });
      return HttpResponse.json(result);
    });
  }),

  creation<ResultCorrectionInput, ResultCorrectionRow>({
    path: '/examinations/exams/:examId/results/corrections',
    permission: 'result_corrections.request',
    shape: shapes.correction,
    find: (data, session, id) =>
      data.resultCorrections.find((row) => row.id === id && seesCorrection(data, session, row)),
    create: ({ data, session, body, params }) => {
      const exam = examBy(data, params.examId!);
      const version = exam?.results.at(-1);
      const { studentId, examSubjectId, componentId } = body;
      const student = version?.students.find((item) => item.student.id === studentId);
      const subject = version?.config.subjects.find((item) => item.id === examSubjectId);
      const component = subject?.components.find((item) => item.id === componentId);
      if (!exam || !version || !student || !subject || !component) return missing();
      const no = requestRefusal(data, session, exam, student.section.id, examSubjectId);
      if (no) return refused(no);
      if (body.resultVersion !== version.version) return stale();
      const before = publishedMark(version, body);
      if (!before) return missing();
      const after: ComponentMark = { componentId, state: body.state, marks: body.marks };
      if (after.state !== 'present' && after.marks !== null) {
        return fieldsProblem({ marks: 'not_with_state' });
      }
      const code = markProblem(component, after, version.policy.rules);
      if (code) return fieldsProblem({ marks: code });
      if (sameMark(before, after)) return fieldsProblem({ marks: 'no_change' });
      const waiting = data.resultCorrections.some(
        (row) =>
          row.status === 'requested' &&
          row.examId === exam.id &&
          row.studentId === studentId &&
          row.componentId === componentId,
      );
      if (waiting) return conflict('correction', 'already_requested');
      const row: ResultCorrectionRow = {
        id: nextId(data, 'rco'),
        version: 1,
        status: 'requested',
        examId: exam.id,
        resultVersion: version.version,
        newVersion: null,
        studentId,
        sectionId: student.section.id,
        examSubjectId,
        componentId,
        before,
        after,
        reason: body.reason.trim(),
        requestedById: session.user.id,
        requestedAt: clock.now,
        decisions: [],
      };
      data.resultCorrections.push(row);
      audit(data, session, {
        action: 'submitted',
        resource: 'result_correction',
        resourceId: row.id,
        resourceName: exam.config.name,
        reason: row.reason,
      });
      tellAbout(
        data,
        {
          en: `A result correction waits: ${exam.config.name.en}`,
          bn: `ফলাফল সংশোধনের অনুরোধ: ${exam.config.name.bn}`,
        },
        {
          permission: 'result_corrections.decide',
          within: sectionBy(data, row.sectionId)!,
        },
        'exam_corrections',
      );
      return row;
    },
    view: ({ data, session, row }) => correctionView(data, session, row),
  }),

  http.get(url('/examinations/corrections'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { session } = context;
    const may =
      can(session, 'result_corrections.request') ||
      can(session, 'result_corrections.decide') ||
      canEverywhere(session, 'results.publish');
    if (!may) return forbidden();
    const wrong = filtersOf(info.request, { status: ['requested', 'approved', 'rejected'] }, []);
    if (wrong) return wrong;
    const data = context.read();
    const params = queryOf(info.request);
    const rows = context.empty
      ? []
      : data.resultCorrections.filter(
          (row) =>
            seesCorrection(data, session, row) &&
            (!params.get('status') || row.status === params.get('status')) &&
            (!params.get('examId') || row.examId === params.get('examId')),
        );
    const items: ResultCorrection[] = [...rows]
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt) || b.id.localeCompare(a.id))
      .map((row) => correctionView(data, session, row));
    return HttpResponse.json(paginate(items, info.request));
  }),

  command<ExamDecision, ResultCorrectionRow>({
    path: '/examinations/corrections/:correctionId/decision',
    permission: 'result_corrections.decide',
    shape: shapes.decision,
    find: (data, session, { correctionId }) =>
      data.resultCorrections.find(
        (row) => row.id === correctionId && seesCorrection(data, session, row),
      ),
    refusal: ({ data, session, row, body }) => {
      const no = decisionRefusal(data, session, row);
      if (no) return no;
      if (body.decision === 'rejected') {
        return body.note.trim() ? null : fieldsProblem({ note: 'required' });
      }
      // Another correction may have changed the same mark since this one was asked for.
      const latest = examBy(data, row.examId)!.results.at(-1);
      return sameMark(publishedMark(latest, row), row.before)
        ? null
        : { fields: { correction: 'changed_since' } };
    },
    versionOf: (row) => row.version,
    run: ({ data, session, row, body }) => {
      const exam = examBy(data, row.examId)!;
      const more = body.decision === 'approved' && needsAnother(data, row);
      row.decisions.push({
        byId: session.user.id,
        at: clock.now,
        decision: body.decision,
        note: body.note.trim(),
      });
      row.version += 1;
      if (!more) row.status = body.decision;
      if (row.status === 'approved') {
        const latest = exam.results.at(-1)!;
        const next = snapshot(data, exam, recalculated(data, latest, row), {
          publishedAt: clock.now,
          byId: session.user.id,
          reason: row.reason,
          correctionId: row.id,
        });
        exam.results.push(next);
        exam.version += 1;
        row.newVersion = next.version;
        addExamEvent(data, session, exam.events, 'result_corrected', row.reason);
        tellFamily(data, row.studentId, {
          en: `A result was corrected: ${exam.config.name.en}`,
          bn: `ফলাফল সংশোধন হয়েছে: ${exam.config.name.bn}`,
        });
      }
      audit(data, session, {
        action: 'decided',
        resource: 'result_correction',
        resourceId: row.id,
        resourceName: exam.config.name,
        changes: [{ field: 'decision', before: null, after: plain(body.decision) }],
        reason: body.note || row.reason,
      });
      if (!more) {
        tellAbout(
          data,
          {
            en: `Your correction was decided: ${exam.config.name.en}`,
            bn: `আপনার সংশোধনের সিদ্ধান্ত হয়েছে: ${exam.config.name.bn}`,
          },
          { userId: row.requestedById },
          'exam_corrections',
        );
      }
    },
    view: ({ data, session, row }) => correctionView(data, session, row),
  }),

  // For families there is only reading: the published version, and nothing that is in progress.
  http.get(url('/me/results'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'student')) return forbidden();
    const data = context.read();
    const student = studentOfMember(data, context.session.membership!.id);
    if (!student) return missing();
    return HttpResponse.json(context.empty ? [] : ownResults(data, student.id));
  }),

  http.get(url('/me/children/:studentId/results'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    if (!holdsRole(context, 'guardian')) return forbidden();
    const data = context.read();
    const link = linksInForce(data, context).find((row) => row.studentId === info.params.studentId);
    if (!link) return missing();
    return HttpResponse.json(context.empty ? [] : ownResults(data, link.studentId));
  }),
];
