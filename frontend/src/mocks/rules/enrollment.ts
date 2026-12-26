import type { LocalizedText } from '@/api/types';
import { yearClosed } from '../data/links';
import { isOpen, sectionOf, seated } from '../data/students';
import type { Dataset, EnrollmentRow } from '../data/types';
import { sharesRolls, type Fields } from './academics';

export interface Place {
  sectionId: string;
  sessionId: string | null;
  roll: number;
}

const active = (rows: readonly { id: string; status: string }[], id: string) =>
  rows.some((row) => row.id === id && row.status === 'active');

/** The rolls already in use next to a section. */
export function rollsIn(data: Dataset, sectionId: string, except?: string): Set<number> {
  const section = data.sections.find((row) => row.id === sectionId)!;
  const { rollScope } = data.enrollmentRules;
  return new Set(
    data.enrollments
      .filter(
        (row) =>
          row.id !== except &&
          !row.closedAs &&
          sharesRolls(rollScope, section, sectionOf(data, row)),
      )
      .map((row) => row.roll),
  );
}

export function nextRoll(data: Dataset, sectionId: string): number {
  const used = rollsIn(data, sectionId);
  let roll = 1;
  while (used.has(roll)) roll += 1;
  return roll;
}

/** The sessions of a year a class may belong to. */
export const sessionsFor = (data: Dataset, yearId: string, classId: string) =>
  data.sessions.filter(
    (row) => row.yearId === yearId && row.status === 'active' && row.classIds.includes(classId),
  );

/**
 * Whether a class is where its students finish: the highest one of its session.
 * It follows from the saved sessions, so a school that ends with Class 10 and one
 * that goes on to Class 12 both fit.
 */
export function isLastClass(
  data: Dataset,
  { sectionId, sessionId }: { sectionId: string; sessionId: string | null },
): boolean {
  const section = data.sections.find((row) => row.id === sectionId)!;
  const levelOf = (id: string) => data.classes.find((row) => row.id === id)?.level ?? 0;
  const session = data.sessions.find((row) => row.id === sessionId);
  const together =
    session?.classIds ??
    data.sessions.find(
      (row) => row.yearId === section.yearId && row.classIds.includes(section.classId),
    )?.classIds;
  if (together) return Math.max(...together.map(levelOf)) === levelOf(section.classId);
  // Years from before sessions were kept: the last year of school and of higher secondary.
  return [10, 12].includes(levelOf(section.classId));
}

/**
 * Whether someone can sit in a section with this roll. Admission, import,
 * promotion and a correction by hand all come through here, so they can never
 * follow different rules.
 */
export function placeProblems(
  data: Dataset,
  { sectionId, sessionId, roll }: Place,
  { studentId, current }: { studentId?: string; current?: EnrollmentRow } = {},
): Fields {
  const fields: Fields = {};
  const section = data.sections.find((row) => row.id === sectionId);
  if (!section) return { sectionId: 'unknown' };
  const year = data.years.find((row) => row.id === section.yearId);
  const level = data.classes.find((row) => row.id === section.classId);
  if (yearClosed(data, section.yearId)) fields.sectionId = 'closed';
  else if (year?.status !== 'active' && year?.status !== 'upcoming') {
    fields.sectionId = 'inactive_year';
  } else if (
    section.status !== 'active' ||
    level?.status !== 'active' ||
    !active(data.shifts, section.shiftId) ||
    !active(data.campuses, section.campusId) ||
    (section.groupId && !active(data.groups, section.groupId))
  ) {
    fields.sectionId = 'inactive_record';
  } else if (section.groupId && !level.groupIds.includes(section.groupId)) {
    fields.sectionId = 'group_not_in_class';
  } else if (seated(data, sectionId).filter((row) => row !== current).length >= section.capacity) {
    fields.sectionId = 'section_full';
  }
  const sessions = sessionsFor(data, section.yearId, section.classId);
  if (sessionId ? !sessions.some((row) => row.id === sessionId) : sessions.length > 0) {
    fields.sessionId = sessionId ? 'unknown' : 'required';
  }
  if (!Number.isInteger(roll) || roll < 1 || roll > 9999) fields.roll = 'number';
  else if (rollsIn(data, sectionId, current?.id).has(roll)) fields.roll = 'roll_taken';
  const twice = data.enrollments.some(
    (row) =>
      row.studentId === studentId &&
      row !== current &&
      isOpen(data, row) &&
      sectionOf(data, row).yearId === section.yearId,
  );
  if (twice) fields.sectionId = 'already_enrolled';
  return fields;
}

export const cleanId = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toUpperCase();

export function idProblem(data: Dataset, value: string, memberId?: string): string | null {
  if (!value) return 'required';
  if (!/^[A-Z0-9][A-Z0-9._/-]{2,19}$/.test(value)) return 'code_format';
  const used = data.members.some(
    (row) => row.id !== memberId && row.institutionalId.toUpperCase() === value,
  );
  return used ? 'duplicate' : null;
}

/** The next free student ID, counting on from the highest one with the school's prefix. */
export function suggestedId(data: Dataset): string {
  const { idPrefix } = data.enrollmentRules;
  const highest = data.members.reduce((most, { institutionalId }) => {
    const rest = institutionalId.startsWith(idPrefix) && institutionalId.slice(idPrefix.length);
    return rest && /^\d{1,9}$/.test(rest) ? Math.max(most, Number(rest)) : most;
  }, 1000);
  return `${idPrefix}${highest + 1}`;
}

const same = (a: LocalizedText, b: LocalizedText) =>
  a.en.trim().toLowerCase() === b.en.trim().toLowerCase() || a.bn.trim() === b.bn.trim();

/** A student with this name and birthday. Two of them are almost certainly one child. */
export const knownStudent = (data: Dataset, name: LocalizedText, dateOfBirth: string) =>
  data.students.find((row) => {
    if (row.personal.dateOfBirth !== dateOfBirth) return false;
    const member = data.members.find((item) => item.id === row.memberId)!;
    return same(data.people[member.userId]!.name, name);
  });
