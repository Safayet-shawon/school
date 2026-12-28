import type {
  ComponentMark,
  ExamConfig,
  ExamPolicy,
  ExamResults,
  OwnExamResult,
  ResultBlock,
  ResultCorrection,
  ResultFigures,
  Session,
  StudentResult,
} from '@/api/types';
import { can, canEverywhere } from '@/platform/access/permissions';
import { overallResult } from '@/platform/examinations/calculate';
import { exact, over, rounded, sum } from '@/platform/examinations/exact';
import { addDays } from '@/shared/school-time';
import { today } from '../clock';
import { actsAs, type Refusal } from './discipline';
import { marksInForce, openAdjustments, resultIn, rosterChanged } from './exam-marks';
import type { ExamRow, ResultCorrectionRow, ResultVersionRow } from './exam-types';
import { examBy, examPolicy, examSummary, registersOf, subjectOf } from './examinations';
import { yearClosed } from './links';
import { actorName, nameOfId, plain } from './names';
import { currentPolicy } from './policies';
import { studentRef } from './registers';
import { reachesCourse, sectionBy, sectionRef, subjectRef } from './schedule';
import { classRef } from './students';
import type { Dataset } from './types';

const outside = { scope: true } as const;
const not = (field: string, code: string): Refusal => ({ fields: { [field]: code } });

/* ------------------------------------------------------------ Calculation */

/** The results as the marks stand now, one line for each student of the examination. */
export function calculate(data: Dataset, row: ExamRow): StudentResult[] {
  const policy = examPolicy(data, row.config)!;
  const registers = registersOf(data, row.id);
  return row.config.sectionIds.flatMap((sectionId) => {
    const own = registers.filter((item) => item.sectionId === sectionId);
    const marks = own.map((item) => ({
      subject: subjectOf(row, item.examSubjectId)!,
      entries: new Map(marksInForce(data, item).map((entry) => [entry.studentId, entry])),
    }));
    const rolls = new Map(
      marks.flatMap(({ entries }) => [...entries.values()].map((e) => [e.studentId, e.roll])),
    );
    return [...rolls]
      .sort(([, a], [, b]) => a - b)
      .map(([studentId, roll]) => {
        // Somebody who joined between two sessions has no line in the first register. That
        // subject is open and not failed.
        const subjects = marks.map(({ subject, entries }) =>
          resultIn(data, subject, entries.get(studentId)?.components ?? [], policy),
        );
        return {
          student: studentRef(data, studentId, roll),
          section: sectionRef(data, sectionId),
          subjects,
          ...overallResult(subjects, policy),
        };
      });
  });
}

const average = (values: readonly number[], decimals: number) =>
  values.length === 0
    ? null
    : rounded(over(sum(values.map(exact)), exact(values.length)), decimals, 'half_up');

export function figuresOf(students: readonly StudentResult[]): ResultFigures {
  const of = (status: StudentResult['status']) =>
    students.filter((item) => item.status === status).length;
  return {
    students: students.length,
    complete: students.length - of('incomplete'),
    passed: of('passed'),
    failed: of('failed'),
    incomplete: of('incomplete'),
    averageGpa: average(
      students.flatMap((item) => (item.gpa === null ? [] : [item.gpa])),
      2,
    ),
  };
}

function subjectFigures(
  data: Dataset,
  config: ExamConfig,
  students: readonly StudentResult[],
): ExamResults['subjects'] {
  return config.subjects.flatMap((subject) => {
    const own = students.flatMap(
      (item) => item.subjects.find((one) => one.examSubjectId === subject.id) ?? [],
    );
    if (own.length === 0) return [];
    const percents = own.flatMap((item) => (item.percent === null ? [] : [item.percent]));
    const of = (status: string) => own.filter((item) => item.status === status).length;
    return {
      subject: subjectRef(data, subject.subjectId),
      class: classRef(data, subject.classId),
      students: own.length,
      passed: of('passed'),
      failed: of('failed'),
      incomplete: of('incomplete'),
      averagePercent: average(percents, 1),
      highest: percents.length > 0 ? Math.max(...percents) : null,
      lowest: percents.length > 0 ? Math.min(...percents) : null,
    };
  });
}

/* ------------------------------------------------------------ Publication */

/** What stands between an examination and its results. */
export function blocksOf(data: Dataset, row: ExamRow): ResultBlock[] {
  const registers = registersOf(data, row.id);
  const blocks: ResultBlock[] = [];
  const add = (code: ResultBlock['code'], count: number, severity: 'blocking' | 'warning') => {
    if (count > 0) blocks.push({ code, count, severity });
  };
  const of = (...states: string[]) =>
    registers.filter((item) => states.includes(item.state)).length;
  add('cancelled', row.cancelled ? 1 : 0, 'blocking');
  add('already_published', row.results.length > 0 ? 1 : 0, 'blocking');
  add('no_schedule', row.schedules.length === 0 ? 1 : 0, 'blocking');
  if (blocks.length > 0) return blocks;
  add('not_submitted', of('not_started', 'draft'), 'blocking');
  add('not_verified', of('submitted'), 'blocking');
  add('not_approved', of('verified'), 'blocking');
  add('open_adjustments', registers.flatMap(openAdjustments).length, 'blocking');
  add('roster_changed', registers.filter((item) => rosterChanged(data, item)).length, 'blocking');
  // An open absence may stay open for long. It holds up that student, not the whole school.
  const open = calculate(data, row).filter((item) => item.status === 'incomplete').length;
  add('incomplete_results', open, 'warning');
  return blocks;
}

export const isReady = (blocks: readonly ResultBlock[]) =>
  blocks.every((item) => item.severity === 'warning');

export function publicationRefusal(data: Dataset, session: Session, row: ExamRow): Refusal | null {
  if (!canEverywhere(session, 'results.publish')) return outside;
  if (yearClosed(data, row.config.yearId)) return not('results', 'year_closed');
  const block = blocksOf(data, row).find((item) => item.severity === 'blocking');
  if (block) return not('results', block.code);
  // Whoever approved marks does not also publish them.
  const approved = registersOf(data, row.id).some((item) =>
    item.approvals.some(({ byId }) => byId === session.user.id),
  );
  return approved ? not('results', 'approved_it') : null;
}

/** Copies everything a result depends on, so that nothing saved later can reach it. */
export function snapshot(
  data: Dataset,
  row: ExamRow,
  students: StudentResult[],
  facts: Pick<ResultVersionRow, 'publishedAt' | 'byId' | 'reason' | 'correctionId'>,
): ResultVersionRow {
  return structuredClone({
    version: (row.results.at(-1)?.version ?? 0) + 1,
    ...facts,
    policy: row.results.at(-1)?.policy ?? examPolicy(data, row.config)!,
    config: row.config,
    students,
  });
}

/* ---------------------------------------------------------------- Reading */

/** Published results reach a class teacher and a head as well, each for their own sections. */
export const reachesResults = (data: Dataset, session: Session, sectionId: string) =>
  reachesCourse(session, 'results.view', sectionBy(data, sectionId));

export const seesResults = (data: Dataset, session: Session, row: ExamRow) =>
  canEverywhere(session, 'results.view') ||
  (row.results.length > 0 && row.config.sectionIds.some((id) => reachesResults(data, session, id)));

export function resultsView(
  data: Dataset,
  session: Session,
  row: ExamRow,
  version: ResultVersionRow | null,
  sectionId: string | null,
): ExamResults {
  const blocks = blocksOf(data, row);
  const config = version?.config ?? row.config;
  const students = (version?.students ?? calculate(data, row)).filter(({ section }) =>
    reachesResults(data, session, section.id),
  );
  const shown = students.filter(({ section }) => !sectionId || section.id === sectionId);
  return {
    exam: examSummary(data, session, row),
    policy: version?.policy ?? examPolicy(data, row.config)!,
    version: version?.version ?? null,
    versions: [...row.results]
      .reverse()
      .map(({ byId, publishedAt, reason, correctionId, version: number }) => ({
        version: number,
        publishedAt,
        by: actorName(data, byId),
        reason,
        correctionId,
      })),
    ready: isReady(blocks),
    blocks,
    figures: figuresOf(shown),
    sections: config.sectionIds.flatMap((id) => {
      const own = students.filter(({ section }) => section.id === id);
      return own.length > 0 ? [{ section: sectionRef(data, id), figures: figuresOf(own) }] : [];
    }),
    subjects: subjectFigures(data, config, shown),
    students: shown,
    may: {
      publish: publicationRefusal(data, session, row) === null,
      export: canEverywhere(session, 'results.export'),
      correct:
        version !== null &&
        version === row.results.at(-1) &&
        can(session, 'result_corrections.request') &&
        students.some(({ section }) =>
          config.subjects.some(
            ({ id }) => requestRefusal(data, session, row, section.id, id) === null,
          ),
        ),
    },
  };
}

/** What a family reads: the newest version, and nothing about how it came about. */
export function ownResults(data: Dataset, studentId: string): OwnExamResult[] {
  return data.exams
    .flatMap((row): OwnExamResult[] => {
      const version = row.results.at(-1);
      const result = version?.students.find((item) => item.student.id === studentId);
      if (!version || !result) return [];
      const type = data.examTypes.find((item) => item.id === version.config.typeId);
      const { status, gpa, grade, total, maxTotal, subjects } = result;
      return [
        {
          examId: row.id,
          exam: version.config.name,
          type: type?.name ?? plain('—'),
          year: nameOfId(data, version.config.yearId) ?? plain('—'),
          section: result.section.name,
          roll: result.student.roll,
          studentName: result.student.name,
          version: version.version,
          publishedAt: version.publishedAt,
          scale: version.policy.template.name,
          sample: version.policy.sample,
          status,
          gpa,
          grade,
          total,
          maxTotal,
          subjects,
        },
      ];
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/* ------------------------------------------------------------ Corrections */

const rulesOf = (data: Dataset) => currentPolicy(data, 'corrections', today()).corrections!;
/** Who decides comes from the approval policy, like every other request of the school. */
const approvalRule = (data: Dataset) =>
  currentPolicy(data, 'approvals', today()).approvals!.rules.find(
    (rule) => rule.kind === 'result_correction',
  );

export function requestRefusal(
  data: Dataset,
  session: Session,
  row: ExamRow,
  sectionId: string,
  examSubjectId: string,
): Refusal | null {
  const rules = rulesOf(data);
  const version = row.results.at(-1);
  const subjectId = version?.config.subjects.find((item) => item.id === examSubjectId)?.subjectId;
  if (!version || !subjectId) return not('results', 'not_published');
  const course = { sectionId, subjectId };
  if (
    !reachesCourse(session, 'result_corrections.request', sectionBy(data, sectionId), subjectId) ||
    !actsAs(data, session, rules.requestedBy, course)
  ) {
    return outside;
  }
  if (yearClosed(data, row.config.yearId) && !rules.allowInClosedYear) {
    return { locked: true, fields: { results: 'year_closed' } };
  }
  return today() > addDays(row.results[0]!.publishedAt.slice(0, 10), rules.windowDays)
    ? not('results', 'too_late')
    : null;
}

const positionOf = (row: ResultCorrectionRow) => row.decisions.length;

/** The roles whose turn it is: the approvers first, then the second approver if there is one. */
function rolesInTurn(data: Dataset, row: ResultCorrectionRow) {
  const rule = approvalRule(data);
  if (!rule) return [];
  return positionOf(row) === 0 ? rule.approvers : rule.secondApprover ? [rule.secondApprover] : [];
}

/** Asked before the first decision is written down: whether somebody else has to agree as well. */
export const needsAnother = (data: Dataset, row: ResultCorrectionRow) =>
  positionOf(row) === 0 && Boolean(approvalRule(data)?.secondApprover);

export function decisionRefusal(
  data: Dataset,
  session: Session,
  row: ResultCorrectionRow,
): Refusal | null {
  const exam = examBy(data, row.examId)!;
  const subject = subjectOf(exam, row.examSubjectId)!;
  const course = { sectionId: row.sectionId, subjectId: subject.subjectId };
  if (
    !reachesCourse(
      session,
      'result_corrections.decide',
      sectionBy(data, row.sectionId),
      subject.subjectId,
    )
  ) {
    return outside;
  }
  if (row.status !== 'requested') return not('correction', 'already_decided');
  if (!actsAs(data, session, rolesInTurn(data, row), course)) return outside;
  if (row.requestedById === session.user.id) return not('correction', 'own_request');
  if (row.decisions.some((item) => item.byId === session.user.id)) {
    return not('correction', 'already_decided');
  }
  if (yearClosed(data, exam.config.yearId) && !rulesOf(data).allowInClosedYear) {
    return { locked: true, fields: { correction: 'year_closed' } };
  }
  return null;
}

export const publishedMark = (
  version: ResultVersionRow | undefined,
  {
    studentId,
    examSubjectId,
    componentId,
  }: Pick<ResultCorrectionRow, 'studentId' | 'examSubjectId' | 'componentId'>,
): ComponentMark | null => {
  const part = version?.students
    .find((item) => item.student.id === studentId)
    ?.subjects.find((item) => item.examSubjectId === examSubjectId)
    ?.components.find((item) => item.componentId === componentId);
  return part ? { componentId, state: part.state, marks: part.marks } : null;
};

export const sameMark = (a: ComponentMark | null, b: ComponentMark) =>
  a !== null && a.state === b.state && a.marks === b.marks;

/** The published version with one mark changed, under the rules it was published with. */
export function recalculated(
  data: Dataset,
  version: ResultVersionRow,
  row: Pick<ResultCorrectionRow, 'studentId' | 'examSubjectId' | 'componentId' | 'after'>,
): StudentResult[] {
  const subject = version.config.subjects.find((item) => item.id === row.examSubjectId)!;
  return version.students.map((item) => {
    if (item.student.id !== row.studentId) return item;
    const subjects = item.subjects.map((one) =>
      one.examSubjectId === row.examSubjectId
        ? resultIn(
            data,
            subject,
            one.components.map(({ componentId, state, marks }) =>
              componentId === row.componentId ? row.after : { componentId, state, marks },
            ),
            version.policy as ExamPolicy,
          )
        : one,
    );
    return { ...item, subjects, ...overallResult(subjects, version.policy) };
  });
}

export function correctionView(
  data: Dataset,
  session: Session,
  row: ResultCorrectionRow,
): ResultCorrection {
  const exam = examBy(data, row.examId)!;
  const basis = exam.results.find((item) => item.version === row.resultVersion)!;
  const subject = basis.config.subjects.find((item) => item.id === row.examSubjectId)!;
  const before = basis.students.find((item) => item.student.id === row.studentId)!;
  const after = recalculated(data, basis, row).find((item) => item.student.id === row.studentId)!;
  const last = row.decisions.at(-1);
  return {
    id: row.id,
    version: row.version,
    status: row.status,
    exam: { id: exam.id, name: basis.config.name },
    resultVersion: row.resultVersion,
    newVersion: row.newVersion,
    student: before.student,
    section: before.section,
    subject: subjectRef(data, subject.subjectId),
    component: subject.components.find((item) => item.id === row.componentId)!.name,
    before: row.before,
    after: row.after,
    reason: row.reason,
    requestedBy: actorName(data, row.requestedById),
    requestedAt: row.requestedAt,
    decidedBy: last ? actorName(data, last.byId) : null,
    decidedAt: last?.at ?? null,
    note: last?.note ?? '',
    effect: {
      gpaBefore: before.gpa,
      gpaAfter: after.gpa,
      gradeBefore: before.grade,
      gradeAfter: after.grade,
    },
    mayDecide: decisionRefusal(data, session, row) === null,
  };
}

export function seesCorrection(data: Dataset, session: Session, row: ResultCorrectionRow) {
  const section = sectionBy(data, row.sectionId);
  const { subjectId } = subjectOf(examBy(data, row.examId)!, row.examSubjectId)!;
  return (
    row.requestedById === session.user.id ||
    canEverywhere(session, 'results.publish') ||
    reachesCourse(session, 'result_corrections.decide', section, subjectId)
  );
}
