import type {
  ComponentMark,
  ExamPolicy,
  ExamSubjectInput,
  MarkAdjustment,
  MarksIssue,
  MarksRegister,
  MarksRegisterSummary,
  RegisterState,
  Session,
  SubjectResult,
} from '@/api/types';
import { can, canEverywhere } from '@/platform/access/permissions';
import { markProblem, subjectResult } from '@/platform/examinations/calculate';
import { today } from '../clock';
import { isTeacher } from '../rules/academics';
import type { AdjustmentRow, MarksEntryRow, MarksRegisterRow, SubmissionRow } from './exam-types';
import { examBy, examPolicy, historyOf, studentsOf, subjectOf } from './examinations';
import { actsAs, type Refusal } from './discipline';
import { yearClosed } from './links';
import { actorName } from './names';
import { studentRef } from './registers';
import { personRef, reachesCourse, sectionBy, sectionRef, subjectRef } from './schedule';
import type { Dataset } from './types';

const outside = { scope: true } as const;
const not = (field: string, code: string): Refusal => ({ fields: { [field]: code } });

export const examOf = (data: Dataset, row: MarksRegisterRow) => examBy(data, row.examId)!;
export const setupOf = (data: Dataset, row: MarksRegisterRow) =>
  subjectOf(examOf(data, row), row.examSubjectId)!;

const isHandedIn = (row: MarksRegisterRow) => !['not_started', 'draft'].includes(row.state);
export const submissionOf = (row: MarksRegisterRow): SubmissionRow | undefined =>
  isHandedIn(row) ? row.submissions.at(-1) : undefined;

/* ------------------------------------------------------------------ Marks */

const nothing = (componentId: string): ComponentMark => ({
  componentId,
  state: 'not_entered',
  marks: null,
});

/** One mark for each component, in the order of the setup. What nobody entered says so. */
export const markFor = (entry: MarksEntryRow | undefined, componentId: string) =>
  entry?.components.find((item) => item.componentId === componentId) ?? nothing(componentId);

const complete = (subject: ExamSubjectInput, entry: MarksEntryRow): MarksEntryRow => ({
  ...entry,
  components: subject.components.map(({ id }) => markFor(entry, id)),
});

/** The students and marks as handed in. Before that, the class list of the examination day. */
export function originalEntries(data: Dataset, row: MarksRegisterRow): MarksEntryRow[] {
  const subject = setupOf(data, row);
  const submission = submissionOf(row);
  if (submission) return submission.entries.map((entry) => complete(subject, entry));
  return studentsOf(data, examOf(data, row), row).map(({ studentId, roll }) =>
    complete(subject, {
      studentId,
      roll,
      components: row.draft.find((entry) => entry.studentId === studentId)?.components ?? [],
    }),
  );
}

const adjustmentsNow = (row: MarksRegisterRow) => {
  const round = submissionOf(row)?.round;
  return row.adjustments.filter((item) => item.round === round);
};
export const openAdjustments = (row: MarksRegisterRow) =>
  adjustmentsNow(row).filter((item) => item.status === 'proposed');

/** What counts: the marks as handed in, with the adjustments somebody approved. */
export function marksInForce(data: Dataset, row: MarksRegisterRow): MarksEntryRow[] {
  const approved = adjustmentsNow(row).filter((item) => item.status === 'approved');
  return originalEntries(data, row).map((entry) => ({
    ...entry,
    components: entry.components.map(
      (mark) =>
        approved.findLast(
          (item) => item.studentId === entry.studentId && item.componentId === mark.componentId,
        )?.after ?? mark,
    ),
  }));
}

export const resultIn = (
  data: Dataset,
  subject: ExamSubjectInput,
  marks: readonly ComponentMark[],
  policy: ExamPolicy,
): SubjectResult => ({
  examSubjectId: subject.id,
  subject: subjectRef(data, subject.subjectId),
  optional: subject.optional,
  weight: subject.weight,
  ...subjectResult(subject, marks, policy),
});

/* ----------------------------------------------------------------- Checks */

/** Whether the class list of the examination day still is the one that was handed in. */
export function rosterChanged(data: Dataset, row: MarksRegisterRow) {
  const submission = submissionOf(row);
  if (!submission) return false;
  const now = studentsOf(data, examOf(data, row), row).map((item) => item.studentId);
  const then = submission.entries.map((item) => item.studentId);
  return now.length !== then.length || now.some((id) => !then.includes(id));
}

export function issuesOf(data: Dataset, row: MarksRegisterRow): MarksIssue[] {
  const { rules } = examPolicy(data, examOf(data, row).config)!;
  const subject = setupOf(data, row);
  const entries = marksInForce(data, row);
  const whole = (code: MarksIssue['code']) => ({ code, studentId: null, componentId: null });
  return [
    ...(entries.length === 0 ? [whole('no_students')] : []),
    ...(rosterChanged(data, row) ? [whole('roster_changed')] : []),
    ...openAdjustments(row).map(({ studentId, componentId }) => ({
      code: 'open_adjustment' as const,
      studentId,
      componentId,
    })),
    ...entries.flatMap((entry) =>
      subject.components.flatMap((component) => {
        const code = markProblem(component, markFor(entry, component.id), rules);
        return code ? [{ code, studentId: entry.studentId, componentId: component.id }] : [];
      }),
    ),
  ];
}

/** What stops a register from being verified or approved. */
const isSound = (data: Dataset, row: MarksRegisterRow) => issuesOf(data, row).length === 0;

/* ---------------------------------------------------------------- Persons */

export const enters = (session: Session, row: MarksRegisterRow) =>
  row.teacherId === session.user.id && can(session, 'marks.enter');

const verifies = (session: Session) => canEverywhere(session, 'marks.verify');

/** The policy names the roles. The permission says for which part of the school. */
export function approves(data: Dataset, session: Session, row: MarksRegisterRow) {
  const { subjectId } = setupOf(data, row);
  const { rules } = examPolicy(data, examOf(data, row).config)!;
  return (
    reachesCourse(session, 'marks.approve', sectionBy(data, row.sectionId), subjectId) &&
    actsAs(data, session, rules.approvalBy, { sectionId: row.sectionId, subjectId })
  );
}

/** Marks in progress are for the teacher, the controller and, once handed in, the approvers. */
export const seesRegister = (data: Dataset, session: Session, row: MarksRegisterRow) =>
  enters(session, row) || verifies(session) || (isHandedIn(row) && approves(data, session, row));

const handedInBy = (row: MarksRegisterRow, userId: string) =>
  row.teacherId === userId || row.submissions.some((item) => item.byId === userId);

/* --------------------------------------------------------------- Refusals */

function closedFor(data: Dataset, row: MarksRegisterRow): Refusal | null {
  const exam = examOf(data, row);
  if (exam.cancelled) return not('exam', 'cancelled');
  if (exam.results.length > 0) return { locked: true, fields: { exam: 'published' } };
  if (yearClosed(data, exam.config.yearId)) {
    return { locked: true, fields: { exam: 'year_closed' } };
  }
  return null;
}

export function entryRefusal(
  data: Dataset,
  session: Session,
  row: MarksRegisterRow,
): Refusal | null {
  if (!enters(session, row)) return outside;
  const closed = closedFor(data, row);
  if (closed) return closed;
  if (isHandedIn(row)) return { locked: true, fields: { register: 'submitted' } };
  const { marksOpenOn, marksCloseOn } = examOf(data, row).config;
  if (today() < marksOpenOn) return not('register', 'not_open');
  // Somebody asked for a correction, so it can be made after the last day as well.
  if (today() > marksCloseOn && row.returned === null) return not('register', 'closed');
  return null;
}

export function verificationRefusal(data: Dataset, session: Session, row: MarksRegisterRow) {
  if (!verifies(session)) return outside;
  const closed = closedFor(data, row);
  if (closed) return closed;
  if (row.state !== 'submitted') return not('register', 'not_submitted');
  if (handedInBy(row, session.user.id)) return not('register', 'own_marks');
  if (openAdjustments(row).length > 0) return not('register', 'open_adjustment');
  return isSound(data, row) ? null : not('register', 'has_issues');
}

export function returnRefusal(data: Dataset, session: Session, row: MarksRegisterRow) {
  const checks = row.state === 'submitted' && verifies(session);
  const decides = row.state === 'verified' && approves(data, session, row);
  if (!verifies(session) && !approves(data, session, row)) return outside;
  const closed = closedFor(data, row);
  if (closed) return closed;
  if (!checks && !decides) {
    // Approved marks come back as well, as long as nothing has been published.
    if (row.state !== 'approved' || !verifies(session)) return not('register', 'not_possible_now');
  }
  if (handedInBy(row, session.user.id)) return not('register', 'own_marks');
  return openAdjustments(row).length > 0 ? not('register', 'open_adjustment') : null;
}

export function approvalRefusal(data: Dataset, session: Session, row: MarksRegisterRow) {
  if (!approves(data, session, row)) return outside;
  const closed = closedFor(data, row);
  if (closed) return closed;
  if (row.state !== 'verified') return not('register', 'not_verified');
  if (handedInBy(row, session.user.id)) return not('register', 'own_marks');
  if (row.verifiedById === session.user.id) return not('register', 'verified_it');
  if (row.approvals.some((item) => item.byId === session.user.id)) {
    return not('register', 'already_approved');
  }
  if (openAdjustments(row).length > 0) return not('register', 'open_adjustment');
  return isSound(data, row) ? null : not('register', 'has_issues');
}

/** Moderation. The teacher's own mark stays as it was, whatever is decided. */
export function proposalRefusal(data: Dataset, session: Session, row: MarksRegisterRow) {
  if (!verifies(session)) return outside;
  const closed = closedFor(data, row);
  if (closed) return closed;
  if (row.state !== 'submitted' && row.state !== 'verified') {
    return not('register', 'not_possible_now');
  }
  return handedInBy(row, session.user.id) ? not('register', 'own_marks') : null;
}

export function adjustmentRefusal(
  data: Dataset,
  session: Session,
  row: MarksRegisterRow,
  adjustment: AdjustmentRow,
) {
  if (!approves(data, session, row)) return outside;
  const closed = closedFor(data, row);
  if (closed) return closed;
  if (adjustment.status !== 'proposed' || adjustment.round !== submissionOf(row)?.round) {
    return not('adjustment', 'already_decided');
  }
  if (adjustment.byId === session.user.id) return not('adjustment', 'own_proposal');
  return handedInBy(row, session.user.id) ? not('adjustment', 'own_marks') : null;
}

export function assignmentRefusal(data: Dataset, session: Session, row: MarksRegisterRow) {
  if (!canEverywhere(session, 'exams.manage')) return outside;
  const closed = closedFor(data, row);
  if (closed) return closed;
  return isHandedIn(row) ? not('register', 'submitted') : null;
}

/** Everybody who can be made responsible. The assignment is what gives access to the marks. */
export const markTeachers = (data: Dataset) =>
  data.members.filter((row) => row.category === 'teacher' && isTeacher(data, row.userId));

/* ------------------------------------------------------------------ Views */

export function registerSummary(
  data: Dataset,
  session: Session,
  row: MarksRegisterRow,
): MarksRegisterSummary {
  const exam = examOf(data, row);
  const { config } = exam;
  const { rules } = examPolicy(data, config)!;
  const subject = setupOf(data, row);
  const entries = marksInForce(data, row);
  const marks = entries.map((entry) =>
    subject.components.map((component) => ({
      mark: markFor(entry, component.id),
      problem: markProblem(component, markFor(entry, component.id), rules),
    })),
  );
  const students = (test: (item: (typeof marks)[number][number]) => boolean) =>
    marks.filter((parts) => parts.some(test)).length;
  const state: RegisterState =
    row.state === 'approved' && exam.results.length > 0 ? 'published' : row.state;
  const open = row.state === 'not_started' || row.state === 'draft';
  const blocked = exam.cancelled
    ? 'cancelled'
    : yearClosed(data, config.yearId)
      ? 'year_closed'
      : !open
        ? null
        : !row.teacherId
          ? 'no_teacher'
          : today() < config.marksOpenOn
            ? 'not_open'
            : today() > config.marksCloseOn && row.returned === null
              ? 'closed'
              : null;
  return {
    id: row.id,
    version: row.version,
    state,
    exam: { id: exam.id, name: config.name },
    section: sectionRef(data, row.sectionId),
    subject: subjectRef(data, subject.subjectId),
    teacher: row.teacherId ? personRef(data, row.teacherId) : null,
    counts: {
      students: entries.length,
      complete: marks.filter((parts) => parts.every((item) => !item.problem)).length,
      missing: students((item) => item.problem === 'missing'),
      absent: students((item) => item.mark.state === 'absent'),
      invalid: students((item) => item.problem !== null && item.problem !== 'missing'),
    },
    opensOn: config.marksOpenOn,
    closesOn: config.marksCloseOn,
    blocked,
    returned: row.returned,
    openAdjustments: openAdjustments(row).length,
    approvals: row.approvals.length,
    approvalsNeeded: config.approvalsNeeded,
    may: {
      enter: entryRefusal(data, session, row) === null,
      submit: entryRefusal(data, session, row) === null,
      verify: verificationRefusal(data, session, row) === null,
      return: returnRefusal(data, session, row) === null,
      approve: approvalRefusal(data, session, row) === null,
      propose: proposalRefusal(data, session, row) === null,
      decide: openAdjustments(row).some(
        (item) => adjustmentRefusal(data, session, row, item) === null,
      ),
      assign: assignmentRefusal(data, session, row) === null,
    },
  };
}

const adjustmentView = (
  data: Dataset,
  session: Session,
  row: MarksRegisterRow,
  { round: _, byId, decidedById, ...rest }: AdjustmentRow,
): MarkAdjustment => ({
  ...rest,
  by: actorName(data, byId),
  decidedBy: decidedById ? actorName(data, decidedById) : null,
  mayDecide:
    rest.status === 'proposed' &&
    adjustmentRefusal(data, session, row, { ...rest, round: _, byId, decidedById }) === null,
});

export function registerView(
  data: Dataset,
  session: Session,
  row: MarksRegisterRow,
): MarksRegister {
  const exam = examOf(data, row);
  const subject = setupOf(data, row);
  const policy = examPolicy(data, exam.config)!;
  const summary = registerSummary(data, session, row);
  const original = new Map(originalEntries(data, row).map((entry) => [entry.studentId, entry]));
  return {
    summary,
    components: subject.components,
    rules: {
      decimals: policy.rules.marksDecimals,
      allowExempt: policy.rules.allowExempt,
      sample: policy.sample,
      revision: policy.revision,
    },
    entries: marksInForce(data, row).map(({ studentId, roll, components }) => ({
      student: studentRef(data, studentId, roll),
      components,
      submitted: original.get(studentId)!.components,
      result: resultIn(data, subject, components, policy),
    })),
    issues: issuesOf(data, row),
    adjustments: [...row.adjustments]
      .reverse()
      .map((item) => adjustmentView(data, session, row, item)),
    history: historyOf(data, row.events),
    teachers: summary.may.assign
      ? markTeachers(data).map((member) => personRef(data, member.userId))
      : [],
  };
}
