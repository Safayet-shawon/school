import type { Gender, ImportKind, Relationship, Session } from '@/api/types';
import { latinDigits, phoneFormat } from '@/shared/digits';
import { createStudent, openEnrollment, requestLink } from '../data/lifecycle';
import type { Dataset } from '../data/types';
import { checkText, type Fields } from './academics';
import { birthdayProblem, relationships } from './admissions';
import {
  cleanId,
  idProblem,
  knownStudent,
  placeProblems,
  sessionsFor,
  type Place,
} from './enrollment';

export type StudentKind = Extract<ImportKind, 'students' | 'enrollments' | 'guardians'>;

const kinds: readonly ImportKind[] = ['students', 'enrollments', 'guardians'];
export const isStudentKind = (kind: ImportKind): kind is StudentKind => kinds.includes(kind);

type Values = Record<string, string | undefined>;

const genders: readonly Gender[] = ['female', 'male', 'other'];
const same = (a: string, b: string | undefined) => a.toLowerCase() === b?.trim().toLowerCase();

/** The section of a row, found by the codes the school already uses for its years and sections. */
function placeOf(data: Dataset, values: Values, problems: Fields): Place | null {
  for (const column of ['year', 'section', 'roll']) {
    if (!values[column]) problems[column] = 'required';
  }
  const year = data.years.find((row) => same(row.code, latinDigits(values.year ?? '')));
  if (!year) {
    problems.year ??= 'unknown_code';
    return null;
  }
  const section = data.sections.find(
    (row) => row.yearId === year.id && same(row.code, values.section),
  );
  if (!section) {
    problems.section ??= 'unknown_code';
    return null;
  }
  const roll = latinDigits(values.roll ?? '');
  return {
    sectionId: section.id,
    sessionId: sessionsFor(data, year.id, section.classId)[0]?.id ?? null,
    roll: /^\d{1,4}$/.test(roll) ? Number(roll) : -1,
  };
}

const columnOf: Record<string, string> = {
  sectionId: 'section',
  sessionId: 'section',
  roll: 'roll',
};

function checkPlace(data: Dataset, place: Place | null, problems: Fields, studentId?: string) {
  if (!place) return;
  for (const [field, code] of Object.entries(placeProblems(data, place, { studentId }))) {
    problems[columnOf[field]!] ??= code;
  }
}

/** The student an ID belongs to. Never by name: two children can share one. */
const studentWithId = (data: Dataset, value: string | undefined) => {
  const member = data.members.find(
    (row) => row.category === 'student' && row.institutionalId === cleanId(value),
  );
  return member && data.students.find((row) => row.memberId === member.id);
};

const reason = 'CSV import';

function studentRow(data: Dataset, session: Session, values: Values): Fields {
  const problems: Fields = {};
  const name = { en: values.name_en ?? '', bn: values.name_bn ?? '' };
  const institutionalId = cleanId(values.institutional_id);
  const wrongId = idProblem(data, institutionalId);
  if (wrongId === 'duplicate') return { institutional_id: wrongId };
  if (wrongId) problems.institutional_id = wrongId;
  checkText(problems, 'name_en', name);
  const dateOfBirth = latinDigits(values.date_of_birth ?? '');
  const birthday = birthdayProblem(dateOfBirth);
  if (birthday) {
    problems.date_of_birth = dateOfBirth && birthday === 'required' ? 'date_format' : birthday;
  } else if (knownStudent(data, name, dateOfBirth)) return { name_en: 'known_student' };
  const gender = values.gender?.toLowerCase() as Gender | undefined;
  if (gender && !genders.includes(gender)) problems.gender = 'unknown_value';
  const place = placeOf(data, values, problems);
  checkPlace(data, place, problems);
  if (Object.keys(problems).length > 0 || !place) return problems;
  const student = createStudent(data, session, {
    name,
    institutionalId,
    personal: { dateOfBirth, ...(gender ? { gender } : {}) },
    start: 'invited',
    applicationId: null,
    reason,
  });
  openEnrollment(data, session, student, place, 'import', reason);
  return {};
}

function enrollmentRow(data: Dataset, session: Session, values: Values): Fields {
  const problems: Fields = {};
  const student = studentWithId(data, values.student_id);
  if (!student) problems.student_id = values.student_id ? 'unknown_code' : 'required';
  else if (student.status !== 'active') problems.student_id = 'inactive_student';
  const place = placeOf(data, values, problems);
  checkPlace(data, place, problems, student?.id);
  // Already in a class of that year: nothing else about the row matters.
  if (problems.section === 'already_enrolled') return { student_id: 'already_enrolled' };
  if (Object.keys(problems).length > 0 || !place || !student) return problems;
  openEnrollment(data, session, student, place, 'import', reason);
  student.version += 1;
  return {};
}

const yes = new Set(['yes', 'হ্যাঁ', '1', 'true']);
const no = new Set(['', 'no', 'না', '0', 'false']);

/** Adds a request to be linked. A file can never verify a guardian or give anyone access. */
function guardianRow(data: Dataset, session: Session, values: Values): Fields {
  const problems: Fields = {};
  const student = studentWithId(data, values.student_id);
  if (!student) problems.student_id = values.student_id ? 'unknown_code' : 'required';
  const name = { en: values.name_en ?? '', bn: values.name_bn ?? '' };
  checkText(problems, 'name_en', name);
  const relationship = values.relationship?.toLowerCase().replace(/\s+/g, '_') as Relationship;
  if (!relationships.includes(relationship)) {
    problems.relationship = relationship ? 'unknown_value' : 'required';
  }
  const phone = latinDigits(values.phone ?? '');
  if (!phoneFormat.test(phone)) problems.phone = phone ? 'phone' : 'required';
  const primary = values.primary?.toLowerCase() ?? '';
  if (!yes.has(primary) && !no.has(primary)) problems.primary = 'unknown_value';
  const digits = (value: string) => value.replace(/\D/g, '');
  const known = data.guardianLinks.some(
    (row) =>
      row.studentId === student?.id &&
      ['pending', 'verified'].includes(row.status) &&
      row.relationship === relationship &&
      digits(row.phone) === digits(phone),
  );
  if (known) return { phone: 'duplicate' };
  if (Object.keys(problems).length > 0 || !student) return problems;
  requestLink(data, session, student, { name, relationship, phone, primary: yes.has(primary) });
  return {};
}

/** Checks one row and adds it if nothing is wrong. Answers with a code for each wrong column. */
export function applyStudentRow(
  data: Dataset,
  session: Session,
  kind: StudentKind,
  values: Values,
): Fields {
  const rows = { students: studentRow, enrollments: enrollmentRow, guardians: guardianRow };
  return rows[kind](data, session, values);
}
