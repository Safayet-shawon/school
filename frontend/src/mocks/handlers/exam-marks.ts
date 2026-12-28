import { http, HttpResponse } from 'msw';
import type {
  ComponentMark,
  ExamCommand,
  ExamDecision,
  ExamNoteCommand,
  ExamReasonCommand,
  MarkAdjustmentInput,
  MarksDraftInput,
  OwnExaminations,
  RegisterAssignment,
  Session,
} from '@/api/types';
import { can } from '@/platform/access/permissions';
import { markProblem } from '@/platform/examinations/calculate';
import { clock, today } from '../clock';
import { audit } from '../data/audit';
import { dutyView } from '../data/exam-rooms';
import {
  adjustmentRefusal,
  approvalRefusal,
  approves,
  assignmentRefusal,
  entryRefusal,
  enters,
  examOf,
  issuesOf,
  markFor,
  marksInForce,
  markTeachers,
  originalEntries,
  proposalRefusal,
  registerSummary,
  registerView,
  returnRefusal,
  seesRegister,
  setupOf,
  submissionOf,
  verificationRefusal,
} from '../data/exam-marks';
import type { MarksRegisterRow } from '../data/exam-types';
import {
  addExamEvent,
  bySessionTime,
  examBy,
  examPolicy,
  publishedSchedule,
  scheduleItem,
  sessionOfExam,
  studentsOf,
  tellAbout,
} from '../data/examinations';
import { plain } from '../data/names';
import { sectionBy, sectionRef, subjectRef } from '../data/schedule';
import type { Dataset } from '../data/types';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, nextId, open, paginate, problem, queryOf, url } from '../http';
import type { Fields } from '../rules/academics';
import { examShapes as shapes } from '../rules/exam-shapes';
import { command, conflict } from './exam-commands';

const scoped = { everywhere: false };
type Row = MarksRegisterRow;

const visible = (data: Dataset, session: Session, { registerId }: Record<string, string>) =>
  data.marksRegisters.find((row) => row.id === registerId && seesRegister(data, session, row));

const versionOf = (row: Row) => row.version;

/**
 * Handing something over can end the right to read it, for example once a register went back to
 * its teacher. The answer then still is the record as this very change left it.
 */
const view = ({ data, session, row }: { data: Dataset; session: Session; row: Row }) =>
  registerView(data, session, row);

const nameOf = (data: Dataset, row: Row) => {
  const section = sectionRef(data, row.sectionId).name;
  const subject = subjectRef(data, setupOf(data, row).subjectId).name;
  return { en: `${subject.en}, ${section.en}`, bn: `${subject.bn}, ${section.bn}` };
};

const write = (
  data: Dataset,
  session: Session,
  row: Row,
  kind: string,
  action: Parameters<typeof audit>[2]['action'],
  reason = '',
) => {
  row.version += 1;
  addExamEvent(data, session, row.events, kind, reason);
  audit(data, session, {
    action,
    resource: 'marks_register',
    resourceId: row.id,
    resourceName: nameOf(data, row),
    reason,
  });
};

const tellTeacher = (data: Dataset, row: Row, en: string, bn: string) => {
  if (!row.teacherId) return;
  const name = nameOf(data, row);
  tellAbout(
    data,
    { en: `${en}: ${name.en}`, bn: `${bn}: ${name.bn}` },
    { userId: row.teacherId },
    'own_exams',
  );
};

/** Values nobody can have. What is only missing may wait until the register is handed in. */
function markFields(data: Dataset, row: Row, body: MarksDraftInput): Fields {
  const fields: Fields = {};
  const subject = setupOf(data, row);
  const { rules } = examPolicy(data, examOf(data, row).config)!;
  const roster = new Set(
    studentsOf(data, examOf(data, row), row).map((student) => student.studentId),
  );
  const seen = new Set<string>();
  body.entries.forEach((entry, index) => {
    const at = `entries.${index}`;
    if (!roster.has(entry.studentId)) fields[`${at}.studentId`] = 'not_in_section';
    else if (seen.has(entry.studentId)) fields[`${at}.studentId`] = 'twice';
    seen.add(entry.studentId);
    const parts = new Set<string>();
    entry.components.forEach((mark, position) => {
      const place = `${at}.components.${position}`;
      const component = subject.components.find((item) => item.id === mark.componentId);
      if (!component) return void (fields[`${place}.componentId`] = 'unknown');
      if (parts.has(mark.componentId)) fields[`${place}.componentId`] = 'twice';
      parts.add(mark.componentId);
      // A number beside "absent" would leave open which of the two is meant.
      if (mark.state !== 'present' && mark.marks !== null) {
        fields[`${place}.marks`] = 'not_with_state';
      }
      const code = markProblem(component, mark, rules);
      if (code && code !== 'missing') fields[`${place}.marks`] = code;
    });
  });
  return fields;
}

export const examMarksHandlers = [
  http.get(url('/examinations/marks'), async (info) => {
    const context = await open(info, 'exams.view', scoped);
    if (context instanceof Response) return context;
    const states = ['not_started', 'draft', 'submitted', 'verified', 'approved', 'published'];
    const wrong = filtersOf(
      info.request,
      { state: states, view: ['verification', 'approval', 'missing'] },
      [],
    );
    if (wrong) return wrong;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const wanted = (key: string, value: string | undefined) =>
      !params.get(key) || params.get(key) === value;
    const search = params.get('search')?.trim().toLowerCase() ?? '';
    const asks = params.get('view');
    const items = context.empty
      ? []
      : data.marksRegisters
          .filter((row) => {
            const exam = examOf(data, row);
            return (
              seesRegister(data, session, row) &&
              (!asks || !exam.cancelled) &&
              wanted('examId', row.examId) &&
              wanted('sectionId', row.sectionId) &&
              wanted('classId', sectionBy(data, row.sectionId)?.classId) &&
              wanted('subjectId', setupOf(data, row).subjectId) &&
              (asks !== 'verification' || row.state === 'submitted') &&
              (asks !== 'approval' || (row.state === 'verified' && approves(data, session, row))) &&
              (asks !== 'missing' ||
                (['not_started', 'draft'].includes(row.state) &&
                  today() >= exam.config.marksOpenOn))
            );
          })
          .map((row) => registerSummary(data, session, row))
          .filter(
            (item) =>
              wanted('state', item.state) &&
              [item.exam, item.section, item.subject, item.teacher]
                .flatMap((ref) => (ref ? [ref.name.en, ref.name.bn] : []))
                .join(' ')
                .toLowerCase()
                .includes(search),
          );
    return HttpResponse.json(paginate(items, info.request));
  }),

  http.get(url('/examinations/marks/:registerId'), async (info) => {
    const context = await open(info, 'exams.view', scoped);
    if (context instanceof Response) return context;
    const data = context.read();
    const row = visible(data, context.session, info.params as Record<string, string>);
    return row ? HttpResponse.json(registerView(data, context.session, row)) : missing();
  }),

  command<MarksDraftInput, Row>({
    method: 'put',
    path: '/examinations/marks/:registerId/draft',
    permission: 'marks.enter',
    shape: shapes.marks,
    find: visible,
    refusal: ({ data, session, row }) => entryRefusal(data, session, row),
    versionOf,
    run: ({ data, session, row, body }) => {
      const fields = markFields(data, row, body);
      if (Object.keys(fields).length > 0) return fieldsProblem(fields);
      const rolls = new Map(
        studentsOf(data, examOf(data, row), row).map((item) => [item.studentId, item.roll]),
      );
      const next = new Map(row.draft.map((entry) => [entry.studentId, entry]));
      for (const { studentId, components } of body.entries) {
        const earlier = next.get(studentId);
        const changed = new Map<string, ComponentMark>(
          earlier?.components.map((mark) => [mark.componentId, mark]),
        );
        for (const mark of components) changed.set(mark.componentId, mark);
        next.set(studentId, {
          studentId,
          roll: rolls.get(studentId)!,
          components: [...changed.values()],
        });
      }
      row.draft = [...next.values()];
      const first = row.state === 'not_started';
      row.state = 'draft';
      row.version += 1;
      // Typing goes on for hours. One line says that it began, not one for every save.
      if (first) addExamEvent(data, session, row.events, 'marks_started');
    },
    view,
  }),

  command<ExamCommand, Row>({
    path: '/examinations/marks/:registerId/submission',
    permission: 'marks.enter',
    shape: shapes.command,
    find: visible,
    refusal: ({ data, session, row }) => entryRefusal(data, session, row),
    versionOf,
    run: ({ data, session, row }) => {
      const [issue] = issuesOf(data, row);
      if (issue) return conflict('register', issue.code);
      const entries = structuredClone(originalEntries(data, row));
      row.submissions.push({
        round: row.submissions.length + 1,
        at: clock.now,
        byId: session.user.id,
        entries,
      });
      row.state = 'submitted';
      row.returned = null;
      row.verifiedById = null;
      row.approvals = [];
      write(data, session, row, 'marks_submitted', 'submitted');
      const name = nameOf(data, row);
      tellAbout(
        data,
        { en: `Marks to verify: ${name.en}`, bn: `যাচাইয়ের জন্য নম্বর: ${name.bn}` },
        { permission: 'marks.verify' },
        'exam_verification',
      );
    },
    view,
  }),

  command<ExamNoteCommand, Row>({
    path: '/examinations/marks/:registerId/verification',
    permission: 'marks.verify',
    shape: shapes.note,
    find: visible,
    refusal: ({ data, session, row }) => verificationRefusal(data, session, row),
    versionOf,
    run: ({ data, session, row, body }) => {
      row.state = 'verified';
      row.verifiedById = session.user.id;
      row.approvals = [];
      write(data, session, row, 'marks_verified', 'verified', body.note.trim());
      const name = nameOf(data, row);
      tellAbout(
        data,
        { en: `Marks to approve: ${name.en}`, bn: `অনুমোদনের জন্য নম্বর: ${name.bn}` },
        { permission: 'marks.approve', within: sectionBy(data, row.sectionId)! },
        'exam_approvals',
      );
    },
    view,
  }),

  command<ExamReasonCommand, Row>({
    path: '/examinations/marks/:registerId/return',
    permission: 'exams.view',
    shape: shapes.reason,
    find: visible,
    refusal: ({ data, session, row }) => returnRefusal(data, session, row),
    versionOf,
    run: ({ data, session, row, body }) => {
      // The teacher goes on from what was handed in. The submission itself stays in the history.
      row.draft = structuredClone(submissionOf(row)!.entries);
      row.state = 'draft';
      row.returned = body.reason.trim();
      row.verifiedById = null;
      row.approvals = [];
      write(data, session, row, 'marks_returned', 'rejected', body.reason.trim());
      tellTeacher(data, row, 'Marks came back for correction', 'সংশোধনের জন্য নম্বর ফেরত এসেছে');
    },
    view,
  }),

  command<ExamNoteCommand, Row>({
    path: '/examinations/marks/:registerId/approval',
    permission: 'marks.approve',
    shape: shapes.note,
    find: visible,
    refusal: ({ data, session, row }) => approvalRefusal(data, session, row),
    versionOf,
    run: ({ data, session, row, body }) => {
      row.approvals.push({ byId: session.user.id, at: clock.now });
      const complete = row.approvals.length >= examOf(data, row).config.approvalsNeeded;
      if (complete) row.state = 'approved';
      write(
        data,
        session,
        row,
        complete ? 'marks_approved' : 'marks_first_approval',
        'decided',
        body.note.trim(),
      );
      if (complete) tellTeacher(data, row, 'Marks were approved', 'নম্বর অনুমোদিত হয়েছে');
    },
    view,
  }),

  command<RegisterAssignment, Row>({
    path: '/examinations/marks/:registerId/assignment',
    permission: 'exams.manage',
    shape: shapes.assignment,
    find: visible,
    refusal: ({ data, session, row }) => assignmentRefusal(data, session, row),
    versionOf,
    run: ({ data, session, row, body }) => {
      if (!markTeachers(data).some((member) => member.userId === body.teacherId)) {
        return fieldsProblem({ teacherId: 'unknown' });
      }
      if (body.teacherId === row.teacherId) return fieldsProblem({ teacherId: 'no_change' });
      row.teacherId = body.teacherId;
      write(data, session, row, 'marks_assigned', 'assigned', body.reason.trim());
      tellTeacher(data, row, 'You are responsible for marks', 'আপনি নম্বর দেওয়ার দায়িত্ব পেয়েছেন');
    },
    view,
  }),

  command<MarkAdjustmentInput, Row>({
    path: '/examinations/marks/:registerId/adjustments',
    permission: 'marks.verify',
    shape: shapes.adjustment,
    find: visible,
    refusal: ({ data, session, row }) => proposalRefusal(data, session, row),
    versionOf,
    run: ({ data, session, row, body }) => {
      const { studentId, componentId } = body;
      const component = setupOf(data, row).components.find((item) => item.id === componentId);
      const entry = marksInForce(data, row).find((item) => item.studentId === studentId);
      if (!entry) return fieldsProblem({ studentId: 'not_in_section' });
      if (!component) return fieldsProblem({ componentId: 'unknown' });
      const { rules } = examPolicy(data, examOf(data, row).config)!;
      const after: ComponentMark = { componentId, state: body.state, marks: body.marks };
      if (after.state !== 'present' && after.marks !== null) {
        return fieldsProblem({ marks: 'not_with_state' });
      }
      const code = markProblem(component, after, rules);
      if (code) return fieldsProblem({ marks: code });
      const before = markFor(entry, componentId);
      if (before.state === after.state && before.marks === after.marks) {
        return fieldsProblem({ marks: 'no_change' });
      }
      const { round } = submissionOf(row)!;
      const waiting = row.adjustments.some(
        (item) =>
          item.round === round &&
          item.status === 'proposed' &&
          item.studentId === studentId &&
          item.componentId === componentId,
      );
      if (waiting) return conflict('adjustment', 'already_proposed');
      row.adjustments.push({
        id: nextId(data, 'adj'),
        version: 1,
        round,
        status: 'proposed',
        studentId,
        componentId,
        before,
        after,
        reason: body.reason.trim(),
        byId: session.user.id,
        at: clock.now,
        decidedById: null,
        decidedAt: null,
        note: '',
      });
      // An approval was given for the marks as they were.
      row.approvals = [];
      write(data, session, row, 'adjustment_proposed', 'submitted', body.reason.trim());
      const name = nameOf(data, row);
      tellAbout(
        data,
        { en: `A mark adjustment waits: ${name.en}`, bn: `নম্বর সমন্বয়ের প্রস্তাব: ${name.bn}` },
        { permission: 'marks.approve', within: sectionBy(data, row.sectionId)! },
        'exam_approvals',
      );
    },
    view,
  }),

  command<ExamDecision, Row>({
    path: '/examinations/marks/:registerId/adjustments/:adjustmentId/decision',
    permission: 'marks.approve',
    shape: shapes.decision,
    find: visible,
    refusal: ({ data, session, row, body, params }) => {
      const item = row.adjustments.find((one) => one.id === params.adjustmentId);
      if (!item) return missing();
      const no = adjustmentRefusal(data, session, row, item);
      if (no) return no;
      return body.decision === 'rejected' && !body.note.trim()
        ? fieldsProblem({ note: 'required' })
        : null;
    },
    versionOf: (row, { params }) =>
      row.adjustments.find((one) => one.id === params.adjustmentId)!.version,
    run: ({ data, session, row, body, params }) => {
      const item = row.adjustments.find((one) => one.id === params.adjustmentId)!;
      item.status = body.decision;
      item.version += 1;
      item.decidedById = session.user.id;
      item.decidedAt = clock.now;
      item.note = body.note.trim();
      row.approvals = [];
      row.version += 1;
      addExamEvent(data, session, row.events, `adjustment_${body.decision}`, item.note);
      const text = (mark: ComponentMark) =>
        plain(mark.marks === null ? mark.state : String(mark.marks));
      audit(data, session, {
        action: 'decided',
        resource: 'mark_adjustment',
        resourceId: item.id,
        resourceName: nameOf(data, row),
        changes:
          body.decision === 'approved'
            ? [{ field: 'marks', before: text(item.before), after: text(item.after) }]
            : [],
        reason: item.note || item.reason,
      });
    },
    view,
  }),

  http.get(url('/me/examinations'), async (info) => {
    const context = await open(info, null);
    if (context instanceof Response) return context;
    const { session } = context;
    if (!can(session, 'marks.enter') && !can(session, 'invigilation.own')) {
      return problem(403, 'forbidden', 'Only for teachers and invigilators');
    }
    const data = context.read();
    const own = context.empty
      ? []
      : data.marksRegisters.filter((row) => enters(session, row) && !examOf(data, row).cancelled);
    const sessions = new Map(
      own.flatMap((row) => {
        const exam = examOf(data, row);
        return (publishedSchedule(exam)?.sessions ?? [])
          .filter(
            (item) =>
              item.examSubjectId === row.examSubjectId && item.sectionIds.includes(row.sectionId),
          )
          .map((item) => [`${exam.id} ${item.id}`, scheduleItem(data, exam, item)] as const);
      }),
    );
    const body: OwnExaminations = {
      registers: own.map((row) => registerSummary(data, session, row)),
      schedule: [...sessions.values()].sort(bySessionTime),
      duties:
        context.empty || !can(session, 'invigilation.own')
          ? []
          : data.duties
              .filter(
                (row) =>
                  row.staffId === session.user.id &&
                  row.status === 'published' &&
                  sessionOfExam(examBy(data, row.examId)!, row.sessionId) !== undefined,
              )
              .map((row) => ({ ...dutyView(data, row), history: [] }))
              .sort((a, b) => bySessionTime(a.session, b.session)),
    };
    return HttpResponse.json(body);
  }),
];
