import type { PromotionLine, PromotionLineInput, PromotionProblem, Session } from '@/api/types';
import { yearClosed } from '../data/links';
import { plain } from '../data/names';
import {
  enrollmentStatus,
  isOpen,
  memberOf,
  placementOf,
  reachesPlace,
  reachesStudent,
  seated,
  sectionOf,
  studentName,
} from '../data/students';
import type { Dataset, EnrollmentRow, PromotionLineRow, StudentRow } from '../data/types';
import { sharesRolls } from './academics';
import { isLastClass, rollsIn, sessionsFor } from './enrollment';

interface Plan {
  fromYearId: string;
  toYearId: string;
  lines: readonly PromotionLineRow[];
}

/** Both are needed: seeing the students, and the right to move them to another class. */
export const mayPromote = (data: Dataset, session: Session, student: StudentRow) =>
  reachesStudent(data, session, 'promotions.manage', student) &&
  reachesStudent(data, session, 'students.view', student);

/** The enrollment a promotion starts from. One that ended early has nothing to continue. */
export const fromEnrollment = (data: Dataset, studentId: string, yearId: string) =>
  data.enrollments.find(
    (row) =>
      row.studentId === studentId &&
      sectionOf(data, row).yearId === yearId &&
      enrollmentStatus(data, row) !== 'ended',
  );

const levelOf = (data: Dataset, classId: string) =>
  data.classes.find((row) => row.id === classId)?.level ?? 0;

/** The class after this one, by level. */
export const nextClass = (data: Dataset, classId: string) =>
  data.classes
    .filter((row) => row.status === 'active' && row.level > levelOf(data, classId))
    .sort((a, b) => a.level - b.level)[0];

/** The session a promoted student joins: the one of the year that has the class, if any. */
export const sessionFor = (data: Dataset, section: Dataset['sections'][number]) =>
  sessionsFor(data, section.yearId, section.classId)[0]?.id ?? null;

/**
 * Checks every line against today's records and against the lines before it, so two
 * lines can never take the same roll or the last seat. Nothing is decided here
 * about who deserves to be promoted: that is the choice of the person who prepares it.
 */
export function checkLines(data: Dataset, session: Session, plan: Plan): PromotionLine[] {
  const taken = new Map<string, number>();
  const rolls: { section: Dataset['sections'][number]; roll: number }[] = [];
  const seen = new Set<string>();
  const { rollScope } = data.enrollmentRules;

  return plan.lines.map(({ fromEnrollmentId: _, toEnrollmentId: __, ...line }) => {
    const student = data.students.find((row) => row.id === line.studentId)!;
    const from = fromEnrollment(data, line.studentId, plan.fromYearId);
    const before = from && sectionOf(data, from);
    const section = data.sections.find((row) => row.id === line.sectionId);
    const problems = new Set<PromotionProblem>();
    const warnings: PromotionProblem[] = [];

    if (!from) problems.add('not_enrolled');
    if (student.status !== 'active') problems.add('inactive');
    if (!mayPromote(data, session, student)) problems.add('outside_scope');
    if (
      seen.has(line.studentId) ||
      data.enrollments.some(
        (row) =>
          row.studentId === line.studentId &&
          isOpen(data, row) &&
          sectionOf(data, row).yearId === plan.toYearId,
      )
    ) {
      problems.add('already_enrolled');
    }
    seen.add(line.studentId);

    if (line.decision === 'complete') {
      if (from && !isLastClass(data, from)) problems.add('not_last_class');
    } else if (!section) problems.add('section_missing');
    else {
      if (section.yearId !== plan.toYearId || yearClosed(data, section.yearId)) {
        problems.add('wrong_year');
      }
      if (section.status !== 'active') problems.add('section_missing');
      if (!reachesPlace(session, 'promotions.manage', section)) problems.add('outside_scope');
      const wanted =
        before &&
        (line.decision === 'repeat' ? before.classId : nextClass(data, before.classId)?.id);
      if (wanted !== section.classId) problems.add('wrong_class');
      if (before?.groupId && before.groupId !== section.groupId) warnings.push('group_changes');

      const used = taken.get(section.id) ?? seated(data, section.id).length;
      if (used >= section.capacity) problems.add('section_full');
      taken.set(section.id, used + 1);

      const { roll } = line;
      if (roll === null || !Number.isInteger(roll) || roll < 1 || roll > 9999) {
        problems.add('roll_missing');
      } else {
        const twice = rolls.some(
          (item) => item.roll === roll && sharesRolls(rollScope, section, item.section),
        );
        if (twice || rollsIn(data, section.id).has(roll)) problems.add('roll_taken');
        rolls.push({ section, roll });
      }
    }
    return {
      ...line,
      ...identityOf(data, student),
      from: from ? placementOf(data, from) : null,
      fromRoll: from?.roll ?? null,
      to: section
        ? placementOf(data, { sectionId: section.id, sessionId: sessionFor(data, section) })
        : null,
      problems: [...problems],
      warnings,
    };
  });
}

const identityOf = (data: Dataset, student: StudentRow | undefined) => ({
  name: student ? studentName(data, student) : plain('—'),
  institutionalId: student ? memberOf(data, student).institutionalId : '',
});

/** How a finished promotion looks: from the enrollments it used and made, not from today's rules. */
export const doneLines = (data: Dataset, lines: readonly PromotionLineRow[]): PromotionLine[] =>
  lines.map(({ fromEnrollmentId, toEnrollmentId, ...line }) => {
    const find = (id: string | undefined) => data.enrollments.find((row) => row.id === id);
    const [from, to] = [find(fromEnrollmentId), find(toEnrollmentId)];
    return {
      ...line,
      ...identityOf(
        data,
        data.students.find((row) => row.id === line.studentId),
      ),
      from: from ? placementOf(data, from) : null,
      fromRoll: from?.roll ?? null,
      to: to ? placementOf(data, to) : null,
      problems: [],
      warnings: [],
    };
  });

/**
 * A first proposal for a section: the same section one class higher with the same
 * roll where that is free, and completion for the last class. It says nothing
 * about results, which this phase does not have.
 */
export function suggestLines(
  data: Dataset,
  rows: readonly EnrollmentRow[],
  toYearId: string,
): PromotionLineInput[] {
  const used = new Map<string, Set<number>>();
  return rows.map((row) => {
    const from = sectionOf(data, row);
    const line = { studentId: row.studentId, note: '' };
    if (isLastClass(data, row)) {
      return { ...line, decision: 'complete', sectionId: null, roll: null };
    }
    const level = nextClass(data, from.classId);
    const next = data.sections.filter(
      (item) => item.yearId === toYearId && item.classId === level?.id && item.status === 'active',
    );
    const section =
      next.find((item) => item.shiftId === from.shiftId && item.name.en === from.name.en) ??
      next.find((item) => item.shiftId === from.shiftId) ??
      next[0];
    if (!section) return { ...line, decision: 'promote', sectionId: null, roll: null };
    const rolls = used.get(section.id) ?? rollsIn(data, section.id);
    used.set(section.id, rolls);
    let roll = row.roll;
    while (rolls.has(roll)) roll += 1;
    rolls.add(roll);
    return { ...line, decision: 'promote', sectionId: section.id, roll };
  });
}
